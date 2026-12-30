/**
 * aviso-legal — o email aos Gerentes quando os Termos e a Política mudam.
 *
 * Chamada à mão, uma vez por aviso, com SELECT public.cron_worker_kick('aviso-legal')
 * (não há cron). Quem confere a chamada é o backend-gate. A regra inteira mora
 * em _shared/aviso-legal.ts: primeiro um email de teste, só para
 * contato@convoflow.com.br (CAIXA_DO_TESTE, fixa no código), depois, só com
 * liberado_em gravado no banco, um email por Conta.
 *
 * Runbook: docs/RUNBOOK_aviso_legal.md.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { createLogger } from '../_shared/logger.ts';
import { guardBackendCaller } from '../_shared/backend-gate.ts';
import { corsHeaders } from '../_shared/validation.ts';
import { sendViaResend } from '../_shared/report-core.ts';
import { CAIXA_DO_TESTE, remetenteDoAviso, rodarAvisoLegal, type AvisoLegal } from '../_shared/aviso-legal.ts';

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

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
    logger.error('aviso-legal: ambiente incompleto');
    return json({ error: 'Server misconfigured' }, 500);
  }
  // O nome "ConvoFlow" com o mesmo endereço do secret (que diz "ConvoFlow Relatórios").
  const remetente = remetenteDoAviso(from);
  if (!remetente) {
    logger.error('aviso-legal: remetente em formato desconhecido');
    return json({ error: 'Server misconfigured' }, 500);
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const exigir = (error: { code?: string } | null, onde: string) => {
    if (error) throw new Error(`${onde}: ${error.code ?? 'erro'}`);
  };

  try {
    const resultado = await rodarAvisoLegal({
      agora: new Date(),
      caixaDeTeste: [...CAIXA_DO_TESTE],
      async lerAviso(chave) {
        const { data, error } = await admin
          .from('avisos_legais')
          .select('chave, data_do_aviso, vale_desde, teste_enviado_em, liberado_em')
          .eq('chave', chave)
          .maybeSingle();
        exigir(error, 'ler aviso');
        return data as AvisoLegal | null;
      },
      async marcarTeste(chave) {
        const { error } = await admin
          .from('avisos_legais').update({ teste_enviado_em: new Date().toISOString() }).eq('chave', chave);
        exigir(error, 'marcar teste');
      },
      async proximaConta(chave) {
        const { data, error } = await admin.rpc('aviso_legal_proxima_conta', { p_aviso: chave });
        exigir(error, 'próxima Conta');
        const linha = (data as Array<{ conta_id: string; emails: string[] }> | null)?.[0];
        return linha ? { contaId: linha.conta_id, emails: linha.emails } : null;
      },
      async marcarConta(chave, contaId, situacao) {
        const { error } = await admin
          .from('avisos_legais_envios')
          .update({ situacao, atualizado_em: new Date().toISOString() })
          .eq('aviso', chave)
          .eq('tenant_id', contaId);
        exigir(error, 'marcar Conta');
      },
      async enviar(email) {
        await sendViaResend({ apiKey, from: remetente, ...email });
      },
      registrar: (contaId, situacao) => logger.info('aviso-legal: Conta', { contaId, situacao }),
      esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
    });
    logger.info('aviso-legal: fim', { ...resultado });
    return json({ ...resultado }, resultado.etapa === 'recusado' ? 409 : 200);
  } catch {
    // O erro do Resend pode trazer o endereço: nunca vai para o log nem para a resposta.
    logger.error('aviso-legal: parou no meio');
    return json({ error: 'falhou' }, 500);
  }
});
