/**
 * revenda-avisos-de-atraso — os emails da tolerância de 7 dias (Revenda, F5).
 * Aprovada pelos donos em 16/12/2026: a trava da produção saiu em 18/12/2026
 * (docs/RUNBOOK_revenda_producao.md).
 *
 * POST { acao: 'enviar_pendentes' }
 *   Quem chama: public.revenda_avisos_kick (cron de hora em hora, e logo
 *   depois de "Marcar em atraso"), com o segredo do cron; ou o script de
 *   teste com a chave secreta (_shared/backend-caller.ts).
 *
 * O banco decide o que está devido (public.revendas_para_avisar); o miolo
 * mora em _shared/avisos-de-atraso.ts. A resposta traz só contagens.
 *
 * Segredos: AUTH_EMAIL_FROM (ou REPORT_FROM_EMAIL), RESEND_API_KEY, APP_URL e,
 * só no teste, EMAIL_ENSAIO=1 (guarda no balde `emails-ensaio` em vez de enviar).
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.121.0';
import { createLogger } from '../_shared/logger.ts';
import { rejectUnlessBackendCaller } from '../_shared/backend-caller.ts';
import { revendaLigada } from '../_shared/revenda-ligada.ts';
import { contextoDoAmbiente } from '../_shared/marca-nas-mensagens.ts';
import { BALDE_DE_ENSAIO, transporteDeEmail } from '../_shared/envio-de-email.ts';
import { SemComoEnviar, enviarAvisosPendentes } from '../_shared/avisos-de-atraso.ts';

const logger = createLogger();
const SEM_CORS: Record<string, string> = {};

Deno.serve(async (req: Request) => {
  const json = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), { status, headers: { 'Content-Type': 'application/json' } });

  if (req.method !== 'POST') return json({ error: { code: 'metodo', message: 'Use POST.' } }, 405);

  const getEnv = (k: string) => Deno.env.get(k);
  const url = getEnv('SUPABASE_URL') ?? '';
  const chave = getEnv('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !chave) return json({ error: { code: 'ambiente', message: 'Servidor sem configuração.' } }, 500);
  const admin = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });

  const recusado = await rejectUnlessBackendCaller(req, admin, getEnv, logger, SEM_CORS);
  if (recusado) return recusado;

  let corpo: Record<string, unknown> = {};
  try {
    corpo = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: { code: 'pedido', message: 'Pedido inválido.' } }, 400);
  }
  if (corpo?.acao !== 'enviar_pendentes') {
    return json({ error: { code: 'acao', message: 'Ação desconhecida.' } }, 400);
  }

  // Desligada, nenhum email sai. 200 para o cron não virar erro repetido.
  if (!(await revendaLigada(admin))) return json({ desligada: true });

  const guardar = async (nome: string, conteudo: string) => {
    const { error } = await admin.storage
      .from(BALDE_DE_ENSAIO)
      .upload(nome, new Blob([conteudo], { type: 'application/json' }), { contentType: 'application/json', upsert: false });
    if (error) throw new Error(`ensaio: ${error.message}`);
  };

  try {
    const resumo = await enviarAvisosPendentes({
      db: admin,
      ctx: contextoDoAmbiente(getEnv),
      remetente: getEnv('AUTH_EMAIL_FROM') || getEnv('REPORT_FROM_EMAIL'),
      enviar: transporteDeEmail(getEnv, guardar),
      log: (nivel, msg, extra) => logger[nivel](msg, extra),
    });
    logger.info('avisos de atraso', { ...resumo });
    return json(resumo);
  } catch (erro) {
    if (erro instanceof SemComoEnviar) {
      logger.error('avisos de atraso sem envio', { erro: erro.message });
      return json({ error: { code: 'sem_envio', message: erro.message } }, 503);
    }
    logger.error('avisos de atraso falhou', { erro: String(erro) });
    return json({ error: { code: 'interno', message: 'Não deu certo agora. A próxima rodada tenta de novo.' } }, 500);
  }
});
