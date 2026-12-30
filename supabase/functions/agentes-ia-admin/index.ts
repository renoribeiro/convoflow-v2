import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import Stripe from 'npm:stripe@14.14.0';
import { precoValido, salvarPrecoNoStripe, type PlataformaStripe } from '../_shared/agentes-ia-addon.ts';
import { createLogger } from '../_shared/logger.ts';
import { buildCorsHeaders } from '../_shared/validation.ts';
import { MSG_SEGUNDO_PASSO, SEGUNDO_PASSO_CODE, superadminSemSegundoPasso } from '../_shared/segundo-passo.ts';
import { criarGateway } from '../_shared/ia/provedores/gateway.ts';

/**
 * Admin › Ajustes de IA, o que o banco não consegue fazer: saber se a chave do
 * Vercel AI Gateway existe (secret AI_GATEWAY_API_KEY), ligar a IA e salvar o
 * preço do complemento, que cria o produto e o preço no Stripe.
 *
 * JSON: { acao: 'situacao' } → { chave: true | false }
 *       { acao: 'ligar' }    → testa os dois modelos escolhidos com uma frase
 *                              curta e só então liga a chave geral.
 *       { acao: 'salvar_preco', preco_centavos: 9700 | null } → o preço novo
 *                              vale para quem liga a partir de agora; null tira.
 * Desligar é pela função do banco (agentes_ia_admin_salvar_plataforma).
 *
 * Só o superadmin ativo. A chave nunca é devolvida nem registrada.
 */

/** "gateway 402" → o que o administrador precisa fazer. */
function explicar(erro: unknown): string {
  const status = Number(/gateway (\d{3})/.exec(erro instanceof Error ? erro.message : '')?.[1]);
  if (status === 401 || status === 403) return 'O Vercel não aceitou a chave. Confira se ela foi copiada inteira e se continua ativa.';
  if (status === 402) return 'A conta do Vercel está sem crédito para a IA. Coloque crédito em AI Gateway e tente de novo.';
  if (status === 429) return 'O Vercel pediu para esperar um pouco. Tente de novo em alguns minutos.';
  if (status === 400 || status === 404) return 'O Vercel não aceitou este modelo. Escolha outro e tente de novo.';
  return 'A IA não respondeu. Tente de novo em instantes.';
}

Deno.serve(async (req: Request) => {
  const logger = createLogger(req);
  const corsHeaders = buildCorsHeaders(req.headers.get('origin'));
  const responder = (body: Record<string, unknown>, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return responder({ ok: false, error: 'Method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !service) return responder({ ok: false, error: 'Server misconfigured' }, 500);
  const admin = createClient(url, service, { auth: { persistSession: false } });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return responder({ ok: false, error: 'Missing authorization header' }, 401);
  const { data: { user }, error: erroLogin } = await admin.auth.getUser(token);
  if (erroLogin || !user) return responder({ ok: false, error: 'Invalid token' }, 401);
  const { data: chamador } = await admin.from('profiles').select('role, status').eq('user_id', user.id).maybeSingle();
  if (chamador?.role !== 'superadmin' || chamador.status !== 'active') return responder({ ok: false, error: 'Sem permissão.' }, 403);
  // Código do celular (desligado até SUPERADMIN_EXIGE_AAL2=true).
  if (superadminSemSegundoPasso(chamador.role, req.headers.get('Authorization'))) {
    return responder({ ok: false, error: MSG_SEGUNDO_PASSO, code: SEGUNDO_PASSO_CODE }, 403);
  }

  const body = (await req.json().catch(() => null)) as { acao?: unknown; preco_centavos?: unknown } | null;
  const gateway = criarGateway(Deno.env.get('AI_GATEWAY_API_KEY'));

  if (body?.acao === 'situacao') return responder({ ok: true, chave: gateway !== null }, 200);

  if (body?.acao === 'salvar_preco') {
    const centavos = precoValido(body.preco_centavos);
    if (centavos === undefined) return responder({ ok: false, error: 'Escreva um preço de R$ 1,00 a R$ 100.000,00.' }, 400);
    const chaveStripe = Deno.env.get('STRIPE_SECRET_KEY');
    if (!chaveStripe) return responder({ ok: false, error: 'A cobrança não está configurada no servidor.' }, 500);
    const { data: p, error } = await admin.from('agentes_ia_plataforma').select('stripe_produto_id, stripe_preco_id, stripe_produto_uso_id').maybeSingle();
    if (error || !p) return responder({ ok: false, error: 'Não foi possível ler os ajustes agora.' }, 500);
    const stripe = new Stripe(chaveStripe, { apiVersion: '2024-12-18.acacia' as Stripe.LatestApiVersion, httpClient: Stripe.createFetchHttpClient() });
    try {
      const ids = await salvarPrecoNoStripe(stripe, p as PlataformaStripe, centavos);
      const { error: erroSalvar } = await admin
        .from('agentes_ia_plataforma')
        .update({ ...ids, preco_mensal_centavos: centavos, atualizado_em: new Date().toISOString(), atualizado_por: user.id })
        .eq('id', true);
      if (erroSalvar) throw new Error(erroSalvar.message);
      logger.info('agentes-ia-admin: preço salvo', { centavos });
      return responder({ ok: true }, 200);
    } catch (e) {
      logger.error('agentes-ia-admin: o preço não foi salvo', { erro: e instanceof Error ? e.message : String(e) });
      return responder({ ok: false, error: 'O preço não foi salvo. Tente de novo em instantes.' }, 500);
    }
  }

  if (body?.acao === 'ligar') {
    if (!gateway) {
      return responder({ ok: false, code: 'ia_nao_configurada', error: 'IA não configurada: falta a chave do Vercel no servidor.' }, 422);
    }
    const { data: p, error } = await admin.from('agentes_ia_plataforma').select('modelo_conversa, modelo_apoio').maybeSingle();
    if (error || !p) return responder({ ok: false, error: 'Não foi possível ler os ajustes agora.' }, 500);
    const testes: Array<{ modelo: string; formato: 'json' | 'texto' }> = [
      { modelo: p.modelo_conversa, formato: 'json' },
      { modelo: p.modelo_apoio, formato: 'texto' },
    ];
    for (const t of testes) {
      try {
        await gateway.responder({
          ...t,
          instrucoes: 'Responda em português.',
          conhecimento: '',
          conversa: [{ de: 'cliente', texto: 'Diga só: oi' }],
          maximoDeTokens: 200,
        });
      } catch (e) {
        logger.warn('agentes-ia-admin: o teste falhou', { modelo: t.modelo, erro: e instanceof Error ? e.message : String(e) });
        return responder({ ok: false, code: 'teste_falhou', error: explicar(e) }, 422);
      }
    }
    const { error: erroLigar } = await admin
      .from('agentes_ia_plataforma')
      .update({ ia_ligada: true, atualizado_em: new Date().toISOString(), atualizado_por: user.id })
      .eq('id', true);
    if (erroLigar) return responder({ ok: false, error: 'A IA respondeu, mas não foi possível ligar. Tente de novo.' }, 500);
    logger.info('agentes-ia-admin: IA ligada', { modelo_conversa: p.modelo_conversa, modelo_apoio: p.modelo_apoio });
    return responder({ ok: true }, 200);
  }
  return responder({ ok: false, error: 'Pedido desconhecido.' }, 400);
});
