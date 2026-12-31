import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0'
import { createLogger } from '../_shared/logger.ts'
import { applyReplyCancellations } from '../_shared/followup-reply.ts'
import { ehPedidoParaParar, normalizarPedido } from '../_shared/pedido-para-parar.ts'
import { ehEntregaRepetida } from '../_shared/entrega-repetida.ts'
import { corsHeaders, DataSanitizer } from '../_shared/validation.ts'
import {
  authenticateWahaWebhook,
  WAHA_HMAC_ALGORITHM_HEADER,
  WAHA_HMAC_HEADER,
} from '../_shared/waha-webhook-auth.ts'
import { mapWahaStatus } from '../_shared/instance-control.ts'
import { nomeDoPerfilWaha } from '../_shared/nome-do-perfil.ts'
import {
  emSegundoPlano,
  registrarIgnorada,
  type BancoDaIgnorada,
  type TipoDoEndereco,
} from '../_shared/mensagem-ignorada.ts'
import { remetenteWaha } from '../_shared/waha-remetente.ts'
import {
  checkRateLimitDb,
  getRateLimitIdentifier,
  getRateLimitHeaders,
  createRateLimitResponse,
  RATE_LIMIT_PRESETS
} from '../_shared/rateLimit.ts'

serve(async (req) => {
  const logger = createLogger(req);
  // A hora em que o webhook recebeu: o chatbot não toma como resposta o que
  // chegou antes da pergunta (2026-12-17).
  const recebidaEm = new Date().toISOString();

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  // Need Supabase client early for DB rate limiting
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !supabaseServiceKey) {
    logger.error('Missing Supabase configuration');
    return new Response(JSON.stringify({ error: 'Configuration Error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  // Apply rate limiting
  const clientId = getRateLimitIdentifier(req);
  const rateLimitResult = await checkRateLimitDb(supabase, clientId, {
    ...RATE_LIMIT_PRESETS.webhook,
    keyPrefix: 'waha-webhook'
  });

  if (!rateLimitResult.allowed) {
    logger.warn('Rate limit exceeded', { clientId, retryAfter: rateLimitResult.retryAfter });
    return createRateLimitResponse(
      rateLimitResult.retryAfter!,
      { ...corsHeaders, ...getRateLimitHeaders(rateLimitResult.remaining, rateLimitResult.resetAt, RATE_LIMIT_PRESETS.webhook.maxRequests) }
    );
  }

  try {

    if (req.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 })
    }

    // Quem entrega (desde 2026-10-26): cada número WAHA tem a própria senha
    // de entrega, no cofre, e o servidor do cliente assina o corpo com ela
    // (X-Webhook-Hmac, HMAC-SHA512). A senha única WAHA_WEBHOOK_SECRET saiu:
    // o cliente precisaria conhecê-la e forjaria eventos para todas as Lojas.
    // Regra e por quê: _shared/waha-webhook-auth.ts. O número vem no
    // endereço (?instance=<id>, gravado pelo waha-provision); sem ele, pelo
    // nome da sessão (cadastro antigo).
    const unauthorized = () =>
      new Response(JSON.stringify({ error: 'Unauthorized' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 401,
      });

    const rawBody = await req.text();
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return new Response('Invalid JSON', { status: 400 });
    }
    const sessionName = payload.session || payload.sessionId;

    if (!sessionName) {
      return new Response('Missing session', { status: 400 });
    }

    const instanceParam = new URL(req.url).searchParams.get('instance') ?? '';
    const byId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(instanceParam);
    const { data: instance } = byId
      ? await supabase
          .from('whatsapp_instances')
          .select('id, tenant_id, provider, instance_key, connection_config')
          .eq('id', instanceParam)
          .maybeSingle()
      : await supabase
          .from('whatsapp_instances')
          .select('id, tenant_id, provider, instance_key, connection_config')
          .eq('instance_key', sessionName)
          .maybeSingle();

    // Número desconhecido responde igual a assinatura errada: não revela quais existem.
    if (!instance || instance.provider !== 'waha') {
      logger.warn('WAHA webhook rejected: unknown instance', { session: sessionName, byId });
      return unauthorized();
    }
    const expectedSession = (instance.connection_config as Record<string, unknown> | null)?.sessionName || instance.instance_key;
    if (expectedSession !== sessionName) {
      logger.warn('WAHA webhook rejected: session does not match the instance', { instanceId: instance.id });
      return unauthorized();
    }

    const { data: stored, error: vaultError } = await supabase.rpc('get_instance_provider_credentials', {
      p_instance_id: instance.id,
    });
    if (vaultError) logger.warn('Cofre indisponível ao conferir o webhook WAHA', { instanceId: instance.id });
    const secret = stored && typeof stored === 'object' ? (stored as Record<string, unknown>).webhookSecret : null;

    const auth = await authenticateWahaWebhook({
      rawBody,
      signatureHeader: req.headers.get(WAHA_HMAC_HEADER),
      algorithmHeader: req.headers.get(WAHA_HMAC_ALGORITHM_HEADER),
      secret: typeof secret === 'string' ? secret : null,
    });
    if (!auth.ok) {
      logger.warn('WAHA webhook rejected', { instanceId: instance.id, reason: auth.reason });
      return unauthorized();
    }

    logger.info('Waha webhook received', { event: payload.event, session: sessionName });

    // Map WAHA session status → our `whatsapp_instances.status` vocabulary
    // (o mesmo mapa da ação de estado: _shared/instance-control.ts).
    // Ref: .agent/skills/waha/SKILL.md §2.1
    if (payload.event === 'session.status' || payload.event === 'status') {
      const mapped = mapWahaStatus(
        payload.payload?.status || payload.status || payload.payload?.state,
      );
      if (mapped) {
        await supabase
          .from('whatsapp_instances')
          .update({ status: mapped, updated_at: new Date().toISOString() })
          .eq('id', instance.id);
        logger.info('Instance status synced from WAHA', { id: instance.id, status: mapped });
      }
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    }

    if (payload.event === 'message') {
      const msg = payload.payload || {};
      // Toda mensagem não gravada deixa rastro, sem texto nem telefone
      // (2026-12-31, _shared/mensagem-ignorada.ts).
      const rastro = (motivo: string, tipoDoEndereco: TipoDoEndereco | null = null) =>
        emSegundoPlano(registrarIgnorada(supabase as unknown as BancoDaIgnorada, {
          tenantId: instance.tenant_id,
          instanciaId: instance.id,
          provedor: 'waha',
          evento: 'message',
          motivo,
          idDaMensagem: typeof msg.id === 'string' ? msg.id : (msg.id?._serialized ?? null),
          enviada: msg.fromMe === true,
          tipoDoEndereco,
          tipoDaMensagem: typeof msg.type === 'string' ? msg.type : null,
          ocorridaEm: msg.timestamp,
        }, logger));

      if (msg.fromMe) {
        // O WAHA não grava o que a Loja manda pelo celular (não implementado).
        rastro('enviada_pelo_celular');
        return new Response('Skipped fromMe', { status: 200 });
      }

      // WAHA usa "<numero>@c.us" para contatos; @lid é o endereço novo sem
      // telefone e nunca vira telefone (_shared/waha-remetente.ts).
      const remetente = remetenteWaha(msg);
      if (!remetente.ok) {
        if (remetente.motivo === 'sem_remetente') logger.warn('WAHA message without "from"', { id: msg.id });
        rastro(remetente.motivo, remetente.tipoDoEndereco);
        return new Response('Skipped: ' + remetente.motivo, { status: 200 });
      }
      const phone = DataSanitizer.sanitizePhoneNumber(remetente.telefone);
      // Mídia sem legenda chega sem texto: vira "[Áudio]", "[Imagem]"... (as
      // mesmas marcas do número oficial) para não se perder. WAHA SKILL.md §4.2.
      const content = msg.body || (msg.hasMedia === true ? marcaDaMidia(msg) : '');
      if (!content) {
        rastro('tipo_sem_conteudo', remetente.tipoDoEndereco);
        return new Response('Skipped: no content', { status: 200 });
      }

      // V4: opt-out por palavra-chave — apenas mensagens de texto puro.
      // WAHA SKILL.md §4.2: type='chat' indica texto simples.
      // Guarda se ESTA mensagem foi o pedido para parar: o motor do chatbot não
      // abre bot com ela e encerra, sem enviar nada, o que estiver aberto.
      let pediuParar = false;
      if (phone && content && (msg.type === 'chat' || !msg.type)) {
        pediuParar = await checkOptOutKeyword(supabase, instance.tenant_id, phone, content, logger);
      }

      if (phone && content) {
        // v1 bots (patched RPC ignores v2 bots). The RPC resolves/creates the
        // contact by (phone, tenant) and RETURNS its id — use that directly.
        // receber_mensagem_whatsapp (20261116000002): o mesmo, com o nome do
        // perfil que o motor traz em _data (_shared/nome-do-perfil.ts).
        const { data: rpcResult, error: rpcError } = await supabase.rpc('receber_mensagem_whatsapp', {
          p_phone: phone,
          p_message_content: content,
          p_whatsapp_instance_id: instance.id,
          p_evolution_message_id: msg.id,
          p_nome: nomeDoPerfilWaha(msg, phone),
        });
        // Entrega repetida (o WAHA mandou o mesmo evento duas vezes): o índice
        // único do id da mensagem recusou a gravação (23505; o WAHA guarda o id
        // dele nessa mesma coluna). A primeira entrega já avisou o bot e as
        // automações: parar aqui evita a resposta em dobro. Só vale com o id e só
        // para esse índice; outro erro segue como sempre, e texto igual com id
        // diferente é outra mensagem e é processado.
        if (ehEntregaRepetida(rpcError, typeof msg.id === 'string' ? msg.id : null)) {
          logger.info('Repeated delivery of the same message id; skipping side effects', { id: msg.id });
          return new Response(JSON.stringify({ success: true, duplicate: true }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
          });
        }
        if (rpcError) {
          // Não gravou: nada de bot, automação ou campanha por cima (2026-12-31).
          logger.warn('WAHA message not recorded; side effects skipped', { id: msg.id, code: (rpcError as { code?: string }).code ?? null });
          rastro('erro_ao_gravar', remetente.tipoDoEndereco);
          return new Response(JSON.stringify({ success: false }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 200,
          });
        }
        logger.info('Message processed', { id: msg.id });

        // Resolve contact_id: prefer the RPC result; fall back to phone+tenant.
        let contactId: string | undefined = (rpcResult as any)?.contact_id;
        if (!contactId) {
          const { data: contactRow } = await supabase
            .from('contacts')
            .select('id')
            .eq('phone', phone)
            .eq('tenant_id', instance.tenant_id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          contactId = contactRow?.id as string | undefined;
        }

        if (contactId) {
          // Fire-and-forget: visual-flow chatbot engine (v2 bots).
          invokeChatbotEngine({
            tenant_id: instance.tenant_id,
            whatsapp_instance_id: instance.id,
            contact_id: contactId,
            phone,
            message: content,
            recebida_em: recebidaEm,
            pedido_para_parar: pediuParar,
          }, logger);

          // Follow-up: aplica o que a resposta do contato cancela (não-fatal).
          // Conversão só de tipo: o EdgeLogger aceita o que o Logger de followup-reply manda.
          await applyReplyCancellations(supabase, instance.tenant_id, contactId, logger as Parameters<typeof applyReplyCancellations>[3]);
        }

        // Campaign reply tracking — isolated so it never disrupts message handling.
        // WAHA SKILL.md §4.2: inbound "message" event, payload.from = "<phone>@c.us".
        try {
          await markCampaignExecutionReplied(supabase, phone, logger);
        } catch (replyErr: any) {
          logger.warn('WAHA campaign reply tracking failed (non-fatal)', { error: replyErr.message });
        }
      }
    } else if (payload.event === 'message.ack' || payload.event === 'message.status') {
      const ackData = payload.payload;
      // WAHA SKILL.md §4.1: message.ack event.
      // ack numeric values: 1=server, 2=device/received, 3=read, 4=played
      // Some WAHA versions also send ackName: 'DEVICE' | 'READ' | 'PLAYED'
      // or a string status field.

      let status = 'sent';
      let id = ackData.id;

      // Normalize WAHA message ID — can be string or object with _serialized.
      // SKILL.md §4.2: payload.id = "false_5511...@c.us_3EB0XXXX"
      if (typeof id === 'object' && id._serialized) id = id._serialized;

      if (ackData.ack) {
        if (ackData.ack >= 3) status = 'read';
        else if (ackData.ack === 2) status = 'delivered';
      } else if (ackData.status) {
        status = ackData.status.toLowerCase(); // 'read', 'delivered'
      }

      await supabase.from('messages')
        // `messages` não tem updated_at: com ele a gravação falhava sempre.
        .update({ status: status })
        .eq('evolution_message_id', id); // We store WAHA ID in this column

      logger.info('Message status updated', { id, status });

      // Campaign execution ACK tracking — isolated.
      // Map ack numeric/status to our campaign execution status.
      try {
        if (status === 'delivered' || status === 'read') {
          await updateCampaignExecutionAck(supabase, String(id), status as 'delivered' | 'read', logger);
        }
      } catch (ackErr: any) {
        logger.warn('WAHA campaign ACK update failed (non-fatal)', { id, error: ackErr.message });
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (error: any) {
    logger.error('Error processing Waha webhook', { error: error.message });
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    })
  }
})

/** "[Áudio]", "[Imagem]", "[Vídeo]", "[Sticker]" ou "[Documento]", pelo tipo que o WAHA manda. */
function marcaDaMidia(msg: { type?: string; media?: { mimetype?: string } | null }): string {
  const tipo = `${msg.type ?? ''} ${msg.media?.mimetype ?? ''}`.toLowerCase();
  if (/sticker/.test(tipo)) return '[Sticker]';
  if (/audio|ptt|voice/.test(tipo)) return '[Áudio]';
  if (/image/.test(tipo)) return '[Imagem]';
  if (/video/.test(tipo)) return '[Vídeo]';
  return '[Documento]';
}

/**
 * V4: Opt-out automático por palavra-chave (WAHA).
 * Normaliza o texto (trim, lowercase, remove acentos e pontuação) e verifica
 * se é exatamente uma das palavras/expressões de descadastro.
 * Se sim, chama set_contact_opt_out_by_phone — idempotente e best-effort.
 * Cf. whatsapp-policies/SKILL.md §1.4 e waha/SKILL.md §10 (regras de uso).
 */
async function checkOptOutKeyword(
  supabase: SupabaseClient,
  tenantId: string,
  phone: string,
  rawText: string,
  logger: any,
): Promise<boolean> {
  if (!ehPedidoParaParar(rawText)) return false;
  const normalized = normalizarPedido(rawText);

  try {
    await supabase.rpc('set_contact_opt_out_by_phone', {
      p_tenant: tenantId,
      p_phone: phone,
      p_source: 'keyword',
    });
    logger.info('Opt-out registrado por palavra-chave (WAHA)', {
      tenantId,
      phone: DataSanitizer.sanitizePhoneNumber(phone),
      keyword: normalized,
    });
  } catch (err: any) {
    logger.warn('set_contact_opt_out_by_phone falhou (best-effort)', { error: err.message });
  }
  return true;
}

/**
 * Fire-and-forget invocation of the process-chatbot-message Edge Function.
 * Errors are caught and logged; they must never propagate to the webhook caller.
 */
function invokeChatbotEngine(
  payload: {
    tenant_id: string;
    whatsapp_instance_id: string;
    contact_id: string;
    phone: string;
    message: string;
    /** Quando o webhook recebeu a mensagem (ISO). */
    recebida_em?: string | null;
    /** Esta mensagem foi o pedido para parar (palavra-chave de descadastro). */
    pedido_para_parar?: boolean;
  },
  logger: any,
): void {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const engineSecret = Deno.env.get('CHATBOT_ENGINE_SECRET');

  if (!supabaseUrl || !serviceKey) return;

  const url = `${supabaseUrl}/functions/v1/process-chatbot-message`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${serviceKey}`,
  };
  if (engineSecret) {
    headers['x-internal-secret'] = engineSecret;
  }

  const enginePromise = fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  })
    .then((res) => {
      if (!res.ok) logger.warn('process-chatbot-message returned non-OK', { status: res.status });
    })
    .catch((err: any) => {
      logger.warn('process-chatbot-message invocation failed', { error: err?.message });
    });

  // Keep the isolate alive until the background request completes. Without this,
  // Deno tears the isolate down when the webhook response returns and cancels
  // the in-flight fetch — so the engine would never be invoked.
  try {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- mantido de propósito: @ts-expect-error falharia no Deno se a linha de baixo não tiver erro
    // @ts-ignore EdgeRuntime is a Supabase Edge runtime global
    if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- mantido de propósito: @ts-expect-error falharia no Deno se a linha de baixo não tiver erro
      // @ts-ignore
      EdgeRuntime.waitUntil(enginePromise);
    }
  } catch (_e) {
    // best-effort; ignore
  }
}

// ─── Campaign helpers (isolated) ─────────────────────────────────────────────

/**
 * Find a campaign_execution by provider_message_id and advance to
 * delivered or read. Then recompute metrics for the campaign.
 * Caller must wrap in try/catch — any DB error must not surface to the caller.
 *
 * WAHA SKILL.md §4.1: message.ack event — ack=2 → delivered, ack>=3 → read.
 */
async function updateCampaignExecutionAck(
  supabase: SupabaseClient,
  providerMessageId: string,
  ackStatus: 'delivered' | 'read',
  logger: any,
) {
  const { data: exec } = await supabase
    .from('campaign_executions')
    .select('id, campaign_id, status')
    .eq('provider_message_id', providerMessageId)
    .maybeSingle();

  if (!exec) return;

  // Only advance forward
  const statusOrder: Record<string, number> = { sent: 1, delivered: 2, read: 3 };
  if ((statusOrder[exec.status] ?? 0) >= (statusOrder[ackStatus] ?? 0)) return;

  const updatePayload: Record<string, any> = {
    status: ackStatus,
    updated_at: new Date().toISOString(),
  };
  if (ackStatus === 'delivered') updatePayload.delivered_at = new Date().toISOString();
  if (ackStatus === 'read') updatePayload.read_at = new Date().toISOString();

  await supabase.from('campaign_executions').update(updatePayload).eq('id', exec.id);
  await supabase.rpc('recompute_campaign_metrics', { p_campaign_id: exec.campaign_id });

  logger.info('Campaign execution ACK updated (WAHA)', {
    executionId: exec.id,
    campaignId: exec.campaign_id,
    ackStatus,
    providerMessageId,
  });
}

/**
 * When an inbound message arrives, find the most recent campaign_execution
 * for this phone in status (sent|delivered|read) within the last 7 days and
 * mark it replied.
 * Caller must wrap in try/catch.
 *
 * WAHA SKILL.md §4.2: inbound "message" event, payload.from = "<phone>@c.us".
 */
async function markCampaignExecutionReplied(
  supabase: SupabaseClient,
  phone: string,
  logger: any,
) {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const { data: exec } = await supabase
    .from('campaign_executions')
    .select('id, campaign_id, status')
    .eq('contact_identifier', phone)
    .in('status', ['sent', 'delivered', 'read'])
    .gte('sent_at', sevenDaysAgo)
    .order('sent_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!exec) return;

  await supabase.from('campaign_executions').update({
    status: 'replied',
    replied_at: new Date().toISOString(),
  }).eq('id', exec.id);

  await supabase.rpc('recompute_campaign_metrics', { p_campaign_id: exec.campaign_id });

  logger.info('Campaign execution marked replied (WAHA)', {
    executionId: exec.id,
    campaignId: exec.campaign_id,
    phone: DataSanitizer.sanitizePhoneNumber(phone),
  });
}