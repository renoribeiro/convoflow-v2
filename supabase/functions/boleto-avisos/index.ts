/**
 * boleto-avisos — os emails do boleto (emitido, lembretes, Conta bloqueada).
 *
 * Chamada pelo cron a cada 5 minutos, só quando há o que mandar
 * (public.boleto_avisos_pendentes, migração 20261211000001), via
 * public.cron_worker_kick('boleto-avisos'). Quem confere a chamada é o
 * backend-gate. A regra mora em _shared/boleto-avisos.ts.
 *
 * Runbook: docs/RUNBOOK_boleto.md.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { createLogger } from '../_shared/logger.ts';
import { guardBackendCaller } from '../_shared/backend-gate.ts';
import { corsHeaders } from '../_shared/validation.ts';
import { sendViaResend } from '../_shared/report-core.ts';
import { PDF_MAXIMO_BYTES, pdfDoStripe, rodarAvisosDeBoleto, type AvisoPendente } from '../_shared/boleto-avisos.ts';

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

function base64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

Deno.serve(async (req) => {
  const logger = createLogger(req);
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const denied = await guardBackendCaller(req, logger);
  if (denied) return denied;

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('REPORT_FROM_EMAIL');
  if (!supabaseUrl || !serviceKey || !apiKey || !from) {
    logger.error('boleto-avisos: ambiente incompleto');
    return json({ error: 'Server misconfigured' }, 500);
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  try {
    const r = await rodarAvisosDeBoleto({
      async pendentes() {
        const { data, error } = await admin.rpc('boleto_avisos_pendentes');
        if (error) throw new Error(`pendentes: ${error.code ?? 'erro'}`);
        return (data as AvisoPendente[] | null) ?? [];
      },
      async marcar(invoiceId, tipo, geracao) {
        const { error } = await admin.rpc('boleto_marcar_email', { p_invoice: invoiceId, p_tipo: tipo, p_geracao: geracao });
        if (error) throw new Error(`marcar: ${error.code ?? 'erro'}`);
      },
      async baixarPdf(url) {
        if (!pdfDoStripe(url)) return null;
        const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(8000) });
        if (!res.ok) return null;
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.length === 0 || bytes.length > PDF_MAXIMO_BYTES) return null;
        return base64(bytes);
      },
      async enviar(email) {
        await sendViaResend({ apiKey, from, ...email });
      },
      registrar: (invoiceId, tipo, situacao) => logger.info('boleto-avisos: email', { invoiceId, tipo, situacao }),
      esperar: (ms) => new Promise((ok) => setTimeout(ok, ms)),
    });
    logger.info('boleto-avisos: fim', { ...r });
    return json({ ...r });
  } catch (e) {
    // O erro do Resend pode trazer o endereço: só o começo da mensagem nossa.
    logger.error('boleto-avisos: parou no meio', { erro: e instanceof Error ? e.message.slice(0, 40) : 'erro' });
    return json({ error: 'falhou' }, 500);
  }
});
