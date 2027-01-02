/**
 * email-de-acesso — os emails de login com a marca (Revenda, fase F3).
 *
 * Quem chama: o Supabase Auth (Send Email Hook), a cada convite, nova senha
 * e qualquer outro email de login. Com o gancho ligado o Supabase não envia
 * nada sozinho. O miolo (assinatura, marca, montagem) mora em
 * _shared/gancho-de-email.ts e _shared/emails-de-acesso.ts.
 *
 * Segredos:
 *   SEND_EMAIL_HOOK_SECRETS  o segredo do gancho ("v1,whsec_..."), o mesmo
 *                            gravado na configuração do Auth
 *   AUTH_EMAIL_FROM          remetente ("ConvoFlow <acesso@...>"); sem ele,
 *                            REPORT_FROM_EMAIL
 *   RESEND_API_KEY           o provedor (o mesmo dos relatórios)
 *   APP_URL                  site do ConvoFlow neste ambiente (links sem Revenda)
 *   EMAIL_ENSAIO=1           só no projeto de teste: guarda em vez de enviar
 *
 * verify_jwt = false: o Supabase Auth não manda JWT; quem confere é a
 * assinatura do pedido.
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.121.0';
import { createLogger } from '../_shared/logger.ts';
import { tratarPedidoDoGancho } from '../_shared/gancho-de-email.ts';
import { contextoDoAmbiente } from '../_shared/marca-nas-mensagens.ts';
import { BALDE_DE_ENSAIO, transporteDeEmail } from '../_shared/envio-de-email.ts';

Deno.serve(async (req) => {
  const logger = createLogger(req);
  const getEnv = (k: string) => Deno.env.get(k);

  const supabaseUrl = getEnv('SUPABASE_URL') ?? '';
  const serviceKey = getEnv('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const guardar = async (nome: string, conteudo: string) => {
    const { error } = await admin.storage
      .from(BALDE_DE_ENSAIO)
      .upload(nome, new Blob([conteudo], { type: 'application/json' }), { contentType: 'application/json', upsert: false });
    if (error) throw new Error(`ensaio: ${error.message}`);
  };

  const resposta = await tratarPedidoDoGancho(
    { metodo: req.method, cabecalhos: req.headers, corpo: await req.text() },
    {
      segredos: getEnv('SEND_EMAIL_HOOK_SECRETS'),
      remetente: getEnv('AUTH_EMAIL_FROM') || getEnv('REPORT_FROM_EMAIL'),
      db: admin,
      ctx: contextoDoAmbiente(getEnv),
      enviar: transporteDeEmail(getEnv, guardar),
      log: (nivel, msg, extra) => logger[nivel](msg, extra),
    },
  );

  return new Response(JSON.stringify(resposta.corpo), {
    status: resposta.status,
    headers: { 'Content-Type': 'application/json' },
  });
});
