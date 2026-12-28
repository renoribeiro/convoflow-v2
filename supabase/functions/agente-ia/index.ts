/**
 * agente-ia: o Agente de IA atende uma mensagem que acabou de chegar.
 *
 * Quem chama: só o process-chatbot-message, depois que o chatbot disse que a
 * mensagem não era dele, com `x-internal-secret: <CHATBOT_ENGINE_SECRET>`.
 * Responde 202 na hora e trabalha depois (a resposta da IA leva segundos).
 *
 * A regra inteira está em _shared/ia/motor.ts, testada com a IA simulada. Aqui
 * só se ligam os fios: banco, Gateway e WhatsApp.
 *
 * Sem o secret AI_GATEWAY_API_KEY nada acontece: nem o banco é lido.
 * Nunca registra texto de mensagem nem telefone: só ids e o que o motor fez.
 */

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { createLogger } from '../_shared/logger.ts';
import { corsHeaders } from '../_shared/validation.ts';
import { matchVerifyToken } from '../_shared/cryptoSignature.ts';
import { criarMemoDeAcesso } from '../_shared/conta-acesso.ts';
import { criarCotaDeEnvios } from '../_shared/limites-do-teste.ts';
import { sendBotMessage, type EngineContext, type WhatsAppInstanceLike } from '../_shared/chatbot-engine.ts';
import { criarGateway } from '../_shared/ia/provedores/gateway.ts';
import { buscarNoQueSabe } from '../_shared/ia/busca.ts';
import { ligarBusca } from '../_shared/ia/busca-no-banco.ts';
import { atenderMensagem, type ContextoDoAgente } from '../_shared/ia/motor.ts';
import { avisarSeForFalhaDaChave } from '../_shared/ia/avisar-falha.ts';

/** O mesmo valor que a bolha da conversa reconhece ("Agente de IA"). */
const FONTE_DO_AGENTE = 'agente_ia';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

serve(async (req) => {
  const logger = createLogger(req);
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const segredo = Deno.env.get('CHATBOT_ENGINE_SECRET');
  if (!segredo) return json({ error: 'Not configured' }, 503);
  if (matchVerifyToken(req.headers.get('x-internal-secret'), [segredo]) !== 0) return json({ error: 'Unauthorized' }, 401);

  // Sem a chave, nenhuma chamada à IA é possível.
  const provedor = criarGateway(Deno.env.get('AI_GATEWAY_API_KEY'));
  if (!provedor) return json({ success: true, skipped: 'ia_nao_configurada' });

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return json({ error: 'Configuration Error' }, 500);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const { tenant_id, whatsapp_instance_id, contact_id, phone } = body as Record<string, string>;
  if (!tenant_id || !whatsapp_instance_id || !contact_id || !phone) return json({ error: 'Missing required fields' }, 400);

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const acesso = criarMemoDeAcesso(supabase, (id, erro) => logger.error('agente-ia: não conferi o acesso', { tenant_id: id, erro }));
  const cota = criarCotaDeEnvios(supabase, (id, erro) => logger.error('agente-ia: não conferi o limite do teste', { tenant_id: id, erro }));

  /** RPC que lança: o motor não segue com meia informação. */
  const rpc = async <T>(nome: string, args: Record<string, unknown>): Promise<T> => {
    const { data, error } = await supabase.rpc(nome, args);
    if (error) throw new Error(`${nome}: ${error.message}`);
    return data as T;
  };

  let ultimo: ContextoDoAgente | null = null;
  const trabalho = atenderMensagem({
    provedor,
    agora: () => new Date(),
    esperar: (ms) => new Promise((ok) => setTimeout(ok, ms)),
    contexto: async () =>
      (ultimo = await rpc<ContextoDoAgente | null>('agente_ia_contexto', {
        p_loja: tenant_id,
        p_instancia: whatsapp_instance_id,
        p_contato: contact_id,
      })),
    buscarNoQueSabe: (mensagens, conversa, agente) =>
      buscarNoQueSabe(mensagens, ligarBusca(rpc, { loja: tenant_id, agente, conversa, provedor })),
    podeEnviar: async () => (await acesso.liberada(tenant_id)) && (await cota.podeEnviar(tenant_id)) === 'sim',
    reservar: async (c, a, m) => (await rpc<boolean>('agente_ia_reservar', { p_conversa: c, p_agente: a, p_mensagem: m })) === true,
    sugerir: async (c, a, m, tipo, texto) => {
      await rpc('agente_ia_sugerir', { p_conversa: c, p_agente: a, p_mensagem: m, p_tipo: tipo, p_texto: texto });
    },
    passar: async (c, a, motivo, frase, resumo) => {
      await rpc('agente_ia_passar', { p_conversa: c, p_agente: a, p_motivo: motivo, p_frase: frase, p_resumo: resumo });
    },
    registrarGasto: async (tipo, c, a, modelo, r) => {
      await rpc('agente_ia_registrar_gasto', {
        p_loja: tenant_id,
        p_agente: a,
        p_conversa: c,
        p_tipo: tipo,
        // Quem respondeu de verdade; o pedido fica ao lado (desde 20270101000001).
        p_modelo: r.modelo,
        p_entrada: r.tokensEntrada,
        p_saida: r.tokensSaida,
        p_usd: r.custoUsd,
        p_modelo_pedido: modelo,
        p_fonte: r.custoFonte,
      });
    },
    marcarAvisoDeParada: async (c) => (await rpc<boolean>('agente_ia_marcar_aviso_de_parada', { p_conversa: c })) === true,
    avisarFalhaDaIA: async (codigo) => {
      await avisarSeForFalhaDaChave(supabase, `gateway ${codigo}`, logger);
    },
    enviar: async (texto) => {
      const { data: instance } = await supabase
        .from('whatsapp_instances')
        .select('id, tenant_id, instance_key, provider, connection_config, evolution_api_url, evolution_api_key')
        .eq('id', whatsapp_instance_id)
        .eq('tenant_id', tenant_id)
        .maybeSingle();
      if (!instance) return false;
      const saiu = await sendBotMessage(
        texto,
        { tenant_id, whatsapp_instance_id, contact_id, phone, message: '' },
        { supabase: supabase as unknown as EngineContext['supabase'], logger, instance: instance as WhatsAppInstanceLike },
        FONTE_DO_AGENTE,
      );
      if (saiu) await cota.registrarEnvio(tenant_id);
      return saiu;
    },
  }).then(async (r) => {
    logger.info('agente-ia', { tenant_id, contact_id, ...r });
    // Respondeu sozinho: o cliente entra no follow up, se a Loja ligou. As
    // regras de quem entra estão na função do banco.
    if (r.fez !== 'respondeu' || !ultimo?.agente) return;
    const inscricao = await rpc<string>('agente_ia_inscrever', {
      p_conversa: ultimo.conversation_id,
      p_agente: ultimo.agente.id,
      p_instancia: whatsapp_instance_id,
    });
    logger.info('agente-ia: follow up', { tenant_id, contact_id, inscricao });
  }).catch((e) => logger.error('agente-ia: falhou', { tenant_id, contact_id, error: e instanceof Error ? e.message : String(e) }),
  );

  // deno-lint-ignore no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(trabalho);
  else await trabalho;
  return json({ success: true }, 202);
});
