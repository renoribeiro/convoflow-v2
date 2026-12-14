// =============================================================================
// agentes-ia-complemento: liga ou desliga os Agentes de IA numa Conta que paga
// =============================================================================
// POST { ligar: true | false, conta_id? } com a sessão da pessoa.
//   superadmin: qualquer Conta (conta_id), na tela Admin › Ajustes de IA.
//   Gerente: só a própria Conta, e só com a chave ligada: o secret
//     AGENTES_IA_ADDON_ENABLED ("true"), ou a Conta em AGENTES_IA_ADDON_TEST_CONTAS.
// Mexe na assinatura viva: ligar entra proporcional na próxima fatura; desligar
// sai sem crédito e funciona até o fim do mês pago. As regras e o preço estão
// em _shared/agentes-ia-addon.ts. Conta sem assinatura não passa por aqui (é o
// interruptor sem cobrança, no banco). Runbook: docs/RUNBOOK_agentes_ia.md.
// =============================================================================

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import Stripe from 'npm:stripe@14.14.0';
import { createLogger } from '../_shared/logger.ts';
import { buildCorsHeaders } from '../_shared/validation.ts';
import { apiLiberada } from '../_shared/api/nucleo.ts';
import { AgentesIaError, contaDoPedido, mudarComplemento, type Caller, type ContaDaIa } from '../_shared/agentes-ia-addon.ts';
import { contaComBoletoEmAtraso } from '../_shared/boleto.ts';

Deno.serve(async (req: Request) => {
  const logger = createLogger(req);
  const corsHeaders = buildCorsHeaders(req.headers.get('origin'));
  const responder = (body: Record<string, unknown>, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return responder({ ok: false, error: 'Method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const chaveStripe = Deno.env.get('STRIPE_SECRET_KEY');
  if (!url || !service || !chaveStripe) return responder({ ok: false, error: 'Server misconfigured' }, 500);
  const admin = createClient(url, service, { auth: { persistSession: false } });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return responder({ ok: false, error: 'Missing authorization header' }, 401);
  const { data: { user }, error: erroLogin } = await admin.auth.getUser(token);
  if (erroLogin || !user) return responder({ ok: false, error: 'Invalid token' }, 401);
  const { data: perfil } = await admin.from('profiles').select('role, tenant_id, status, capabilities').eq('user_id', user.id).maybeSingle();
  if (!perfil) return responder({ ok: false, error: 'Sem permissão.' }, 403);
  const chamador = perfil as unknown as Caller;

  const body = (await req.json().catch(() => null)) as { ligar?: unknown; conta_id?: unknown } | null;

  try {
    const conta = contaDoPedido(
      chamador,
      body?.conta_id,
      apiLiberada(Deno.env.get('AGENTES_IA_ADDON_ENABLED'), Deno.env.get('AGENTES_IA_ADDON_TEST_CONTAS'), chamador.tenant_id),
    );
    const { data: p, error: erroPreco } = await admin.from('agentes_ia_plataforma').select('stripe_produto_id, stripe_preco_id').maybeSingle();
    if (erroPreco) throw new Error(erroPreco.message);

    const r = await mudarComplemento(
      {
        stripe: new Stripe(chaveStripe, { apiVersion: '2024-12-18.acacia' as Stripe.LatestApiVersion, httpClient: Stripe.createFetchHttpClient() }),
        produtoId: p?.stripe_produto_id ?? null,
        precoId: p?.stripe_preco_id ?? null,
        now: () => new Date(),
        async loadConta(id): Promise<ContaDaIa | null> {
          const { data: t, error } = await admin.from('tenants').select('id, kind, subscription_id, subscription_status').eq('id', id).maybeSingle();
          if (error) throw new Error(error.message);
          if (!t) return null;
          const { data: c, error: e2 } = await admin.from('agentes_ia_contas').select('ate').eq('tenant_id', id).maybeSingle();
          if (e2) throw new Error(e2.message);
          return { ...(t as Omit<ContaDaIa, 'ate'>), ate: c?.ate ?? null };
        },
        async saveConta(id, patch) {
          const { error } = await admin
            .from('agentes_ia_contas')
            .upsert({ tenant_id: id, ...patch, atualizado_em: new Date().toISOString(), atualizado_por: user.id }, { onConflict: 'tenant_id' });
          if (error) throw new Error(`a assinatura mudou, mas a Conta não: ${error.message}`);
        },
        log: (msg, ctx) => logger.info(msg, ctx),
        emAtraso: (contaId: string) => contaComBoletoEmAtraso(admin, contaId),
      },
      conta,
      body?.ligar,
    );
    return responder({ ok: true, ...r }, 200);
  } catch (e) {
    if (e instanceof AgentesIaError) return responder({ ok: false, error: e.message }, e.status);
    logger.error('agentes-ia-complemento: falhou', { erro: e instanceof Error ? e.message : String(e) });
    return responder({ ok: false, error: 'Não foi possível mudar o complemento agora. Tente de novo.' }, 500);
  }
});
