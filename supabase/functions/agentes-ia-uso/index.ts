// =============================================================================
// agentes-ia-uso: põe o gasto repassado com a IA na próxima fatura
// =============================================================================
// Chamada só pelo cron (public.cron_worker_kick('agentes-ia-uso'), com o
// segredo do cron), uma vez por dia e só quando há mês fechado para lançar:
// public.agentes_ia_uso_fechar() já criou as linhas. As regras e as travas
// contra cobrar duas vezes estão em _shared/agentes-ia-addon.ts.
// =============================================================================

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import Stripe from 'npm:stripe@14.14.0';
import { createLogger } from '../_shared/logger.ts';
import { corsHeaders } from '../_shared/validation.ts';
import { guardBackendCaller } from '../_shared/backend-gate.ts';
import { lancarUsos, type UsoPendente } from '../_shared/agentes-ia-addon.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  const logger = createLogger(req);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const negado = await guardBackendCaller(req, logger);
  if (negado) return negado;

  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const chaveStripe = Deno.env.get('STRIPE_SECRET_KEY');
  if (!url || !service || !chaveStripe) return json({ error: 'Server misconfigured' }, 500);
  const admin = createClient(url, service, { auth: { persistSession: false } });

  try {
    const { data: p, error } = await admin.from('agentes_ia_plataforma').select('stripe_produto_uso_id').maybeSingle();
    if (error) throw new Error(error.message);
    const r = await lancarUsos({
      stripe: new Stripe(chaveStripe, { apiVersion: '2024-12-18.acacia' as Stripe.LatestApiVersion, httpClient: Stripe.createFetchHttpClient() }),
      produtoUsoId: p?.stripe_produto_uso_id ?? null,
      async pendentes() {
        const { data, error: e } = await admin.rpc('agentes_ia_uso_pendentes');
        if (e) throw new Error(e.message);
        return (data ?? []) as UsoPendente[];
      },
      async atualizar(id, patch) {
        const { error: e } = await admin
          .from('agentes_ia_uso_mensal')
          .update({ ...patch, updated_at: new Date().toISOString() })
          .eq('id', id)
          .eq('estado', 'a_lancar');
        if (e) throw new Error(e.message);
      },
      log: (nivel, msg, ctx) => logger[nivel](msg, ctx),
    });
    return json({ ok: true, ...r });
  } catch (e) {
    logger.error('agentes-ia-uso: falhou', { erro: e instanceof Error ? e.message : String(e) });
    return json({ error: 'Internal server error' }, 500);
  }
});
