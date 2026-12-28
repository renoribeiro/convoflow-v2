/**
 * process-chatbot-message — Visual-flow chatbot execution engine.
 *
 * Handles builder_version = 2 chatbots. Legacy (v1) bots continue to be
 * served by the process_incoming_message RPC → job-worker path.
 *
 * Auth: called server-to-server (from webhook functions via
 * supabase.functions.invoke or a direct fetch with service role key).
 * verify_jwt = false in config.toml; callers must pass
 * `x-internal-secret: <CHATBOT_ENGINE_SECRET>` for origin validation. Without
 * the secret in the environment every call is refused (503).
 *
 * SKILL references:
 *   Evolution v2 : .agent/skills/evolution-v2/SKILL.md §3 (send text)
 *   WAHA         : .agent/skills/waha/SKILL.md §3.1 (sendText)
 *   Meta         : .agent/skills/meta-cloud-api/SKILL.md §2.1 (text)
 */

import { criarCotaDeEnvios } from '../_shared/limites-do-teste.ts';
import { CONTA_SEM_ACESSO_CODE, criarMemoDeAcesso } from '../_shared/conta-acesso.ts';
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { createLogger } from '../_shared/logger.ts';
import { SecureError, corsHeaders } from '../_shared/validation.ts';
import { matchVerifyToken } from '../_shared/cryptoSignature.ts';
import {
  processChatbotMessage,
  EngineInput,
  WhatsAppInstanceLike,
} from '../_shared/chatbot-engine.ts';

/**
 * Entrega a mensagem ao Agente de IA (função agente-ia), se a Loja tem um
 * ligado neste número. Sem a chave da IA, sai na primeira linha. Um erro aqui
 * nunca atrapalha o chatbot.
 */
async function chamarAgenteDeIA(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  alvo: { tenant_id: string; whatsapp_instance_id: string; contact_id: string; phone: string },
  segredo: string,
  logger: ReturnType<typeof createLogger>,
): Promise<void> {
  if (!(Deno.env.get('AI_GATEWAY_API_KEY') ?? '').trim()) return;
  try {
    const { data } = await supabase
      .from('agentes_ia')
      .select('id')
      .eq('tenant_id', alvo.tenant_id)
      .eq('ligado', true)
      .contains('instancias', [alvo.whatsapp_instance_id])
      .limit(1);
    if (!data?.length) return;
    const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/agente-ia`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-internal-secret': segredo },
      body: JSON.stringify(alvo),
      signal: AbortSignal.timeout(10_000),
    });
    await r.body?.cancel();
    if (!r.ok) logger.warn('agente-ia recusou', { status: r.status });
  } catch (err) {
    logger.warn('agente-ia não respondeu', { error: String(err) });
  }
}

serve(async (req) => {
  const logger = createLogger(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 405,
    });
  }

  // ------------------------------------------------------------------
  // Origin validation via shared internal secret.
  // This function is called only by other Edge Functions (webhooks).
  // verify_jwt is false (callers don't have user JWTs), so we protect
  // with a shared secret — same pattern as waha-webhook.
  // ------------------------------------------------------------------
  // Item 14, lote 2: falha fechada. Sem CHATBOT_ENGINE_SECRET a função recusa
  // tudo (503) em vez de pular a checagem; a comparação é em tempo constante.
  const engineSecret = Deno.env.get('CHATBOT_ENGINE_SECRET');
  if (!engineSecret) {
    logger.error('process-chatbot-message: CHATBOT_ENGINE_SECRET ausente, recusando tudo');
    return new Response(JSON.stringify({ error: 'Not configured' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 503,
    });
  }
  if (matchVerifyToken(req.headers.get('x-internal-secret'), [engineSecret]) !== 0) {
    logger.warn('process-chatbot-message: rejected — invalid internal secret');
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 401,
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !supabaseServiceKey) {
    logger.error('Missing Supabase configuration');
    return new Response(JSON.stringify({ error: 'Configuration Error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    });
  }

  const {
    tenant_id,
    whatsapp_instance_id,
    contact_id,
    phone,
    message,
    profile_name,
    recebida_em,
  } = body as Record<string, string>;
  // O webhook diz se esta mensagem foi o pedido para parar (boolean, não string).
  const pedido_para_parar = (body as { pedido_para_parar?: unknown }).pedido_para_parar;

  if (!tenant_id || !whatsapp_instance_id || !contact_id || !phone || !message) {
    return new Response(
      JSON.stringify({ error: 'Missing required fields: tenant_id, whatsapp_instance_id, contact_id, phone, message' }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      },
    );
  }

  // Conta sem acesso: a mensagem do cliente já foi gravada pelo webhook. O que
  // não sai é a resposta automática.
  const acesso = criarMemoDeAcesso(supabase, (id, erro) =>
    logger.error('process-chatbot-message: não conferi o acesso', { tenant_id: id, erro }));
  if (!(await acesso.liberada(tenant_id))) {
    logger.info('Conta sem acesso: resposta automática não enviada', { tenant_id });
    return new Response(JSON.stringify({ success: true, skipped: CONTA_SEM_ACESSO_CODE }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  }

  // Teste grátis no limite do dia: a resposta automática também não sai.
  const cota = criarCotaDeEnvios(supabase, (id, erro) =>
    logger.error('process-chatbot-message: não conferi o limite do teste', { tenant_id: id, erro }));
  if ((await cota.podeEnviar(tenant_id)) !== 'sim') {
    logger.info('Teste grátis sem mensagens no dia: resposta automática não enviada', { tenant_id });
    return new Response(JSON.stringify({ success: true, skipped: 'limite_do_teste' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  }

  try {
    // Load WhatsApp instance for provider routing.
    const { data: instance, error: instanceErr } = await supabase
      .from('whatsapp_instances')
      .select('id, tenant_id, instance_key, provider, connection_config, evolution_api_url, evolution_api_key')
      .eq('id', whatsapp_instance_id)
      .eq('tenant_id', tenant_id)
      .single();

    if (instanceErr || !instance) {
      logger.warn('Instance not found', { whatsapp_instance_id, tenant_id });
      return new Response(JSON.stringify({ error: 'Instance not found' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 404,
      });
    }

    const input: EngineInput = {
      tenant_id,
      whatsapp_instance_id,
      contact_id,
      phone,
      message,
      profile_name: typeof profile_name === 'string' ? profile_name : null,
      // Quando o webhook recebeu a mensagem: o que chegou antes da pergunta do
      // bot não vale como resposta. Sem ela (ou inválida), como antes.
      recebida_em: typeof recebida_em === 'string' && !Number.isNaN(Date.parse(recebida_em)) ? recebida_em : null,
      // Sem o campo (webhook antigo), o motor confere o texto com a mesma lista.
      ...(typeof pedido_para_parar === 'boolean' ? { pedido_para_parar } : {}),
    };

    const result = await processChatbotMessage(input, {
      supabase: supabase as any,
      logger,
      instance: instance as WhatsAppInstanceLike,
    });

    logger.info('Chatbot engine result', result);

    // A mensagem não era de chatbot nenhum: pode ser do Agente de IA.
    if (!result.acted) {
      await chamarAgenteDeIA(supabase, { tenant_id, whatsapp_instance_id, contact_id, phone }, engineSecret, logger);
    }

    return new Response(JSON.stringify({ success: true, ...result }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    logger.error('process-chatbot-message unhandled error', { error: errMsg });

    if (err instanceof SecureError) {
      return new Response(JSON.stringify({ error: errMsg }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: err.statusCode,
      });
    }

    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});
