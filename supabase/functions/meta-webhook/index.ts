import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { createLogger } from '../_shared/logger.ts';
import { applyReplyCancellations } from '../_shared/followup-reply.ts';
import { ehPedidoParaParar, normalizarPedido } from '../_shared/pedido-para-parar.ts';
import { corsHeaders, DataSanitizer } from '../_shared/validation.ts';
import { verifyMetaSignatureAny, matchVerifyToken } from '../_shared/cryptoSignature.ts';
import { appSlotName, isDuplicateInsertError, summarizeDelivery, type MetaAppSlot } from '../_shared/meta-webhook-delivery.ts';
import { camposDoStatusFalho } from '../_shared/meta-error-fields.ts';
import { ProviderFactory } from '../_shared/provider-factory.ts';
import { MetaProvider } from '../_shared/whatsapp-providers/meta.ts';
import { nomeDoPerfilMeta } from '../_shared/nome-do-perfil.ts';
import {
  emSegundoPlano,
  registrarIgnorada,
  type BancoDaIgnorada,
  type MensagemIgnorada,
} from '../_shared/mensagem-ignorada.ts';
import { bsuidDaMensagemMeta } from '../_shared/meta-sem-telefone.ts';

/** Grava o rastro da mensagem não gravada em segundo plano (2026-12-31). */
function ignorarMeta(
  supabase: SupabaseClient,
  instance: { id: string; tenant_id: string },
  p: Omit<MensagemIgnorada, 'tenantId' | 'instanciaId' | 'provedor'>,
  logger: ReturnType<typeof createLogger>,
): void {
  emSegundoPlano(registrarIgnorada(supabase as unknown as BancoDaIgnorada, {
    ...p,
    tenantId: instance.tenant_id,
    instanciaId: instance.id,
    provedor: 'meta',
  }, logger));
}
import {
  checkRateLimitDb,
  getRateLimitIdentifier,
  getRateLimitHeaders,
  createRateLimitResponse,
  RATE_LIMIT_PRESETS,
} from '../_shared/rateLimit.ts';
import {
  quemRecebeAvisoDoNumero,
  textoContaDoNumeroMudou,
  textoNumeroRestrito,
  textoQualidadeCaiu,
  type PerfilParaAviso,
} from '../_shared/aviso-do-numero-meta.ts';

/**
 * Meta Cloud API webhook receiver.
 *
 * - GET  /functions/v1/meta-webhook   -> verification handshake
 * - POST /functions/v1/meta-webhook   -> incoming messages and delivery statuses
 *
 * The verify_token used for the GET handshake is global (per Supabase project) and
 * configured via the META_GLOBAL_VERIFY_TOKEN secret. The same token must be set
 * on the Meta App Webhook configuration in the Developer Console.
 *
 * Dois Meta Apps podem apontar para este endpoint ao mesmo tempo. O segundo usa
 * META_APP_SECRET_SECONDARY / META_GLOBAL_VERIFY_TOKEN_SECONDARY, ambos
 * opcionais. A ordem de tentativa é primário, depois secundário; sem match,
 * rejeita (401 no POST, 403 no GET) — não existe bypass.
 *
 * ⚠️ O suporte ao secundário é PERMANENTE, não um remendo de migração. Ele
 * existe para toda troca de app da Meta, presente ou futura: sem ele não há
 * como configurar o webhook do app novo sem derrubar o atual. Terminada uma
 * migração, o procedimento é LIMPAR O VALOR dos dois secrets `_SECONDARY` no
 * Supabase (ou apagá-los) — nunca remover este código. Com o secundário vazio
 * ou ausente, a função se comporta exatamente como com um secret só: o slot
 * vazio nunca casa com nada, nem com token vazio. Isso é coberto por
 * `src/lib/metaWebhookSignature.test.ts` ("secundário ausente se comporta
 * exatamente como só o primário"); quem mexer aqui tem que manter esse teste
 * verde.
 */
serve(async (req) => {
  const logger = createLogger(req);
  // A hora em que o webhook recebeu: o chatbot não toma como resposta o que
  // chegou antes da pergunta (2026-12-17).
  const recebidaEm = new Date().toISOString();

  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const verifyTokenEnv = Deno.env.get('META_GLOBAL_VERIFY_TOKEN');
  const verifyTokenSecondary = Deno.env.get('META_GLOBAL_VERIFY_TOKEN_SECONDARY');
  const appSecret = Deno.env.get('META_APP_SECRET');
  const appSecretSecondary = Deno.env.get('META_APP_SECRET_SECONDARY');
  // Índice 0 = app atual, 1 = app novo. Só o índice entra no log — nunca o valor.
  const APP_SLOT = ['primary', 'secondary'] as const;

  if (!supabaseUrl || !supabaseServiceKey) {
    logger.error('Missing Supabase configuration');
    return new Response(JSON.stringify({ error: 'Configuration Error' }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // GET = verification handshake
  if (req.method === 'GET') {
    const url = new URL(req.url);
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');

    if (!verifyTokenEnv) {
      logger.error('META_GLOBAL_VERIFY_TOKEN is not configured');
      return new Response('Server misconfigured', { status: 500 });
    }

    const tokenSlot = matchVerifyToken(token, [verifyTokenEnv, verifyTokenSecondary]);
    if (mode === 'subscribe' && tokenSlot >= 0 && challenge) {
      logger.info('Meta webhook verified', { app: APP_SLOT[tokenSlot] });
      return new Response(challenge, { status: 200, headers: { 'Content-Type': 'text/plain' } });
    }

    logger.warn('Meta webhook verification failed');
    return new Response('Forbidden', { status: 403 });
  }

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  // Rate limiting (only on POST events)
  const clientId = getRateLimitIdentifier(req);
  const rateLimitResult = await checkRateLimitDb(supabase, clientId, {
    ...RATE_LIMIT_PRESETS.webhook,
    keyPrefix: 'meta-webhook',
  });
  if (!rateLimitResult.allowed) {
    logger.warn('Rate limit exceeded', { clientId, retryAfter: rateLimitResult.retryAfter });
    return createRateLimitResponse(
      rateLimitResult.retryAfter!,
      { ...corsHeaders, ...getRateLimitHeaders(rateLimitResult.remaining, rateLimitResult.resetAt, RATE_LIMIT_PRESETS.webhook.maxRequests) },
    );
  }

  try {
    // Read the raw body BEFORE parsing so we can verify the HMAC against the
    // exact bytes Meta signed. JSON.parse must run on the same string.
    const rawBody = await req.text();

    if (!appSecret) {
      logger.error('META_APP_SECRET is not configured');
      return new Response(JSON.stringify({ error: 'Server misconfigured' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      });
    }

    const signatureHeader = req.headers.get('x-hub-signature-256');
    const signedBy = await verifyMetaSignatureAny(rawBody, signatureHeader, [appSecret, appSecretSecondary]);
    if (signedBy < 0) {
      // Logging detalhado para diagnóstico — quando aparecem 401s recorrentes,
      // estes campos identificam a fonte:
      // - userAgent: distingue Meta (facebookplatform/...) de bots/scanners
      // - sourceIp: identifica origem (Meta vs. outro lugar)
      // - bodyAppId: identifica QUAL Meta App está enviando (apps diferentes
      //   têm secrets diferentes — útil quando há mais de um app apontando
      //   pra esta URL)
      let bodyAppId: string | undefined;
      try {
        const peek = JSON.parse(rawBody);
        bodyAppId = peek?.entry?.[0]?.id;
      } catch {
        // body não é JSON válido — provavelmente scanner ou request malformado
      }
      logger.warn('Invalid Meta webhook signature', {
        hasHeader: !!signatureHeader,
        secondaryConfigured: !!appSecretSecondary,
        userAgent: req.headers.get('user-agent'),
        sourceIp:
          req.headers.get('cf-connecting-ip') ||
          req.headers.get('x-real-ip') ||
          req.headers.get('x-forwarded-for'),
        bodyAppId,
        bodyLength: rawBody.length,
      });
      return new Response(JSON.stringify({ error: 'Invalid signature' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 401,
      });
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      logger.warn('Meta webhook body is not valid JSON');
      return new Response(JSON.stringify({ error: 'Invalid JSON' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      });
    }

    if (payload.object !== 'whatsapp_business_account') {
      logger.warn('Unexpected webhook object', { object: payload.object });
      return new Response(JSON.stringify({ success: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    }

    // UM log por entrega dizendo QUAL app assinou. É o que responde "o app
    // antigo já parou de entregar?" durante uma troca de app (ver o cabeçalho
    // e _shared/meta-webhook-delivery.ts). Nunca o conteúdo, só contagens.
    const app = appSlotName(signedBy);
    const summary = summarizeDelivery(payload);
    logger.info('Meta webhook delivery', { app, ...summary });

    const entries: any[] = Array.isArray(payload.entry) ? payload.entry : [];

    for (const entry of entries) {
      const changes: any[] = Array.isArray(entry.changes) ? entry.changes : [];
      for (const change of changes) {
        // V7: reaja a sinais de saúde/restrição da conta — antes o app os ignorava
        // e só descobria a restrição pelo e-mail da Meta.
        if (change.field === 'account_update') {
          await handleAccountUpdate(supabase, entry, change.value || {}, logger);
          continue;
        }
        if (change.field === 'phone_number_quality_update') {
          await handlePhoneQualityUpdate(supabase, change.value || {}, logger);
          continue;
        }
        // smb_message_echoes: o que a empresa manda pelo app do celular num
        // número em coexistência. O ConvoFlow não grava (não há número assim
        // hoje); cada uma fica registrada como ignorada (2026-12-31).
        if (change.field !== 'messages' && change.field !== 'smb_message_echoes') continue;

        const value = change.value || {};
        const phoneNumberId: string | undefined = value.metadata?.phone_number_id;
        if (!phoneNumberId) {
          logger.warn('Missing phone_number_id in webhook payload');
          continue;
        }

        // Resolve instance via provider + connection_config.phoneNumberId.
        // We also fetch provider/instance_key/connection_config so the
        // ProviderFactory can build a MetaProvider to download inbound media.
        const { data: instance, error: instanceError } = await supabase
          .from('whatsapp_instances')
          .select('id, tenant_id, provider, instance_key, connection_config')
          .eq('provider', 'official')
          .filter('connection_config->>phoneNumberId', 'eq', phoneNumberId)
          .single();

        if (instanceError || !instance) {
          logger.warn('Meta instance not found', { phoneNumberId });
          continue;
        }

        if (change.field === 'smb_message_echoes') {
          const ecos: any[] = Array.isArray(value.message_echoes) ? value.message_echoes : [];
          for (const eco of ecos) {
            ignorarMeta(supabase, instance, {
              evento: 'smb_message_echoes',
              motivo: 'eco_do_celular',
              idDaMensagem: typeof eco?.id === 'string' ? eco.id : null,
              enviada: true,
              tipoDaMensagem: typeof eco?.type === 'string' ? eco.type : null,
              ocorridaEm: eco?.timestamp,
            }, logger);
          }
          continue;
        }

        // Incoming messages
        const messages: any[] = Array.isArray(value.messages) ? value.messages : [];
        for (const msg of messages) {
          // O nome do perfil (value.contacts[].profile.name, SKILL §3.5) vai junto:
          // o contato novo nasce com ele e o Lead novo já sai com o nome.
          await handleIncomingMessage(supabase, instance, msg, logger, app, nomeDoPerfilMeta(value, msg.from), recebidaEm, bsuidDaMensagemMeta(value, msg));
        }

        // Delivery / read statuses
        const statuses: any[] = Array.isArray(value.statuses) ? value.statuses : [];
        for (const status of statuses) {
          await handleStatusUpdate(supabase, status, logger, app);
        }
      }
    }

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error: any) {
    logger.error('Error processing Meta webhook', { error: error.message });
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    });
  }
});

/**
 * V4: Opt-out automático por palavra-chave.
 * Normaliza o texto (trim, lowercase, remove acentos e pontuação) e verifica
 * se é exatamente uma das palavras/expressões de descadastro.
 * Se sim, chama set_contact_opt_out_by_phone — idempotente e best-effort.
 * Cf. whatsapp-policies/SKILL.md §1.4.
 */
async function checkOptOutKeyword(
  supabase: SupabaseClient,
  tenantId: string,
  phone: string,
  rawText: string,
  logger: ReturnType<typeof createLogger>,
): Promise<boolean> {
  if (!ehPedidoParaParar(rawText)) return false;
  const normalized = normalizarPedido(rawText);

  try {
    await supabase.rpc('set_contact_opt_out_by_phone', {
      p_tenant: tenantId,
      p_phone: phone,
      p_source: 'keyword',
    });
    logger.info('Opt-out registrado por palavra-chave (Meta)', {
      tenantId,
      phone: DataSanitizer.sanitizePhoneNumber(phone),
      keyword: normalized,
    });
  } catch (err: any) {
    logger.warn('set_contact_opt_out_by_phone falhou (best-effort)', { error: err.message });
  }
  return true;
}

async function handleIncomingMessage(
  supabase: SupabaseClient,
  instance: {
    id: string;
    tenant_id: string;
    provider?: string;
    instance_key?: string;
    connection_config?: Record<string, any>;
  },
  msg: any,
  logger: ReturnType<typeof createLogger>,
  app: MetaAppSlot | 'unknown' = 'unknown',
  nomeDoPerfil: string | null = null,
  recebidaEm: string | null = null,
  bsuid: string | null = null,
) {
  // Toda mensagem não gravada deixa rastro, sem texto nem telefone (2026-12-31).
  const rastro = (motivo: string, extra: Partial<MensagemIgnorada> = {}) =>
    ignorarMeta(supabase, instance, {
      evento: 'messages',
      motivo,
      idDaMensagem: typeof msg?.id === 'string' ? msg.id : null,
      enviada: false,
      tipoDaMensagem: typeof msg?.type === 'string' ? msg.type : null,
      ocorridaEm: msg?.timestamp,
      ...extra,
    }, logger);

  const rawPhone: string = typeof msg.from === 'string' ? msg.from : '';
  const phone = DataSanitizer.sanitizePhoneNumber(rawPhone);
  if (!phone) {
    // Pessoa com nome de usuário: a Meta pode não mandar o telefone, só o
    // BSUID (_shared/meta-sem-telefone.ts). Fica guardado e o sino avisa.
    logger.warn('Meta message without phone (username/BSUID); not recorded', { id: msg?.id ?? null, comBsuid: !!bsuid });
    rastro('meta_sem_telefone', { tipoDoEndereco: bsuid ? 'bsuid' : 'sem', bsuid });
    return;
  }

  const content = extractMessageContent(msg);
  const messageId: string | undefined = msg.id;

  if (!content || !messageId) {
    logger.info('Skipping Meta message without text content', { type: msg.type });
    rastro(messageId ? 'tipo_sem_conteudo' : 'sem_id', { tipoDoEndereco: 'pessoa' });
    return;
  }

  // V4: checagem de opt-out por palavra-chave — apenas mensagens de texto puro.
  // Guarda se ESTA mensagem foi o pedido para parar: o motor do chatbot não abre
  // bot com ela e encerra, sem enviar nada, o que estiver aberto.
  let pediuParar = false;
  if (msg.type === 'text' && msg.text?.body) {
    pediuParar = await checkOptOutKeyword(supabase, instance.tenant_id, rawPhone, msg.text.body, logger);
  }

  // Webhooks are at-least-once. Drop duplicates before invoking the RPC so we
  // don't double-fire downstream automations on the same wamid.
  const { data: existing, error: dedupError } = await supabase
    .from('messages')
    .select('id')
    .eq('evolution_message_id', messageId)
    .limit(1)
    .maybeSingle();

  if (dedupError) {
    logger.warn('Meta dedup lookup failed, proceeding anyway', { error: dedupError.message });
  } else if (existing) {
    logger.info('Meta message already processed, skipping', { id: messageId, app });
    return;
  }

  // v1 bots (patched RPC ignores v2 bots). The RPC resolves/creates the contact
  // by (phone, tenant) and RETURNS its id — use that directly. Re-querying with
  // an instance filter missed contacts whose whatsapp_instance_id is null or set
  // to another instance (e.g. created before this instance existed), which
  // silently prevented the v2 engine from ever being invoked.
  // receber_mensagem_whatsapp (20261116000002) = process_incoming_message com o
  // nome do perfil: cria o contato novo com ele, preenche o contato sem nome e
  // nunca troca o nome que a Loja digitou.
  const { data: rpcResult, error: rpcError } = await supabase.rpc('receber_mensagem_whatsapp', {
    p_phone: phone,
    p_message_content: content,
    p_whatsapp_instance_id: instance.id,
    p_evolution_message_id: messageId,
    p_nome: nomeDoPerfil,
  });

  if (isDuplicateInsertError(rpcError)) {
    // Duas entregas do mesmo wamid (dois apps inscritos na mesma WABA, ou
    // retry da Meta) passaram pelo SELECT acima ao mesmo tempo; esta perdeu
    // a corrida no índice único. A linha já existe — e o bot já foi chamado
    // pela entrega que ganhou. Parar aqui é o que evita a resposta em dobro.
    logger.info('Meta message duplicate delivery lost the race, skipping side effects', {
      id: messageId,
      app,
      phoneNumberId: instance.connection_config?.phoneNumberId ?? null,
    });
    return;
  }
  if (rpcError) {
    // A mensagem não foi gravada: nada de bot, automação ou mídia por cima de
    // uma mensagem que a conversa não mostra (2026-12-31). Fica o rastro.
    logger.warn('receber_mensagem_whatsapp failed; side effects skipped', { id: messageId, app, code: (rpcError as { code?: string }).code ?? null });
    rastro('erro_ao_gravar', { tipoDoEndereco: 'pessoa' });
    return;
  }

  logger.info('Meta message processed', {
    id: messageId,
    type: msg.type,
    app,
    phoneNumberId: instance.connection_config?.phoneNumberId ?? null,
  });

  // CTWA ad referral: Meta anexa `referral` à PRIMEIRA mensagem quando o lead chega
  // clicando num anúncio Click-to-WhatsApp (Face/Insta). O insert da mensagem é feito
  // pela RPC acima; aqui gravamos o referral na linha recém-criada (identificada pelo
  // wamid) para a aba Conversas mostrar de qual anúncio o lead veio. Best-effort —
  // uma falha aqui nunca deve interromper o processamento do webhook.
  if (msg.referral && typeof msg.referral === 'object') {
    const { error: refError } = await supabase
      .from('messages')
      .update({ ad_referral: msg.referral })
      .eq('evolution_message_id', messageId)
      .eq('direction', 'inbound');
    if (refError) {
      logger.warn('Failed to persist CTWA ad referral', { error: refError.message, id: messageId });
    } else {
      logger.info('CTWA ad referral stored', { id: messageId, sourceType: msg.referral.source_type });
    }
  }

  // Inbound media (audio/image/video/document/sticker): Meta only sends a
  // media_id in the webhook, not a public URL. The RPC above inserts the row as
  // a text placeholder (e.g. "[Áudio]"); here we download the actual file and
  // backfill message_type + media_url so the inbox can render/play it. Run in
  // the background (EdgeRuntime.waitUntil) so the webhook still returns 200 fast
  // even for large files — useMessages refetches and picks up the URL.
  const MEDIA_TYPES = ['audio', 'image', 'video', 'document', 'sticker'];
  if (MEDIA_TYPES.includes(msg.type)) {
    const mediaPromise = persistIncomingMedia(supabase, instance, msg, messageId, logger)
      .catch((err: any) => {
        // Best-effort: on failure the row keeps its placeholder content and no
        // media_url. Never let a media failure break the webhook.
        logger.warn('Failed to persist Meta inbound media', {
          error: err?.message,
          id: messageId,
          type: msg.type,
        });
      });
    try {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- mantido de propósito: @ts-expect-error falharia no Deno se a linha de baixo não tiver erro
      // @ts-ignore EdgeRuntime is a Supabase Edge runtime global
      if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime?.waitUntil) {
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment -- mantido de propósito: @ts-expect-error falharia no Deno se a linha de baixo não tiver erro
        // @ts-ignore
        EdgeRuntime.waitUntil(mediaPromise);
      } else {
        await mediaPromise;
      }
    } catch (_e) {
      // best-effort; ignore
    }
  }

  // Resolve contact_id: prefer the RPC result; fall back to a phone+tenant lookup.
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

    // Campaign reply tracking (additive, isolated). If this contact has a recently-sent
    // campaign message, an inbound reply marks that execution as 'replied'.
    try {
      const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
      const { data: rexecs } = await supabase
        .from('campaign_executions')
        .select('id, campaign_id')
        .eq('contact_id', contactId)
        .in('status', ['sent', 'delivered', 'read'])
        .gte('sent_at', since)
        .order('sent_at', { ascending: false })
        .limit(1);
      const rex = rexecs?.[0] as { id: string; campaign_id: string } | undefined;
      if (rex) {
        await supabase
          .from('campaign_executions')
          .update({ status: 'replied', replied_at: new Date().toISOString() })
          .eq('id', rex.id);
        await supabase.rpc('recompute_campaign_metrics', { p_campaign_id: rex.campaign_id });
        logger.info('Campaign execution marked replied', { execution: rex.id });
      }
    } catch (e) {
      logger.warn('Campaign reply mapping failed', { error: (e as Error).message });
    }
  } else {
    logger.warn('Meta: could not resolve contact_id for chatbot engine', { phone });
  }
}

async function handleStatusUpdate(
  supabase: SupabaseClient,
  status: any,
  logger: ReturnType<typeof createLogger>,
  app: MetaAppSlot | 'unknown' = 'unknown',
) {
  const messageId: string | undefined = status.id;
  const metaStatus: string | undefined = status.status;
  if (!messageId || !metaStatus) return;

  // Meta status values: sent, delivered, read, failed
  const normalized = metaStatus.toLowerCase();

  // Falha que a Meta só conta depois de aceitar o envio (ex.: pagamento,
  // número sem WhatsApp): guarda o código e a mensagem dela na linha, para a
  // próxima falha poder ser explicada (migração 20261008000001).
  const patch: Record<string, unknown> = { status: normalized };
  if (normalized === 'failed') {
    const falha = camposDoStatusFalho(status);
    patch.error_code = falha.error_code;
    patch.error_message = falha.error_message;
    logger.warn('Meta message failed', { id: messageId, code: falha.error_code, app });
  }

  await supabase
    .from('messages')
    .update(patch)
    .eq('evolution_message_id', messageId);

  logger.info('Meta message status updated', { id: messageId, status: normalized, app });

  // Campaign delivery/read tracking (additive, isolated — never disrupt status handling).
  // The wamid we stored as campaign_executions.provider_message_id on send equals status.id.
  try {
    if (normalized === 'delivered' || normalized === 'read') {
      const { data: execs } = await supabase
        .from('campaign_executions')
        .select('id, campaign_id, status')
        .eq('provider_message_id', messageId)
        .limit(1);
      const exec = execs?.[0] as { id: string; campaign_id: string; status: string } | undefined;
      if (exec) {
        // Never downgrade (read -> delivered) on out-of-order acks.
        const rank: Record<string, number> = {
          pending: 0, processing: 0, skipped: 0, failed: 1, sent: 1, delivered: 2, read: 3, replied: 4,
        };
        if ((rank[normalized] ?? 0) > (rank[exec.status] ?? 0)) {
          const patch: Record<string, unknown> = { status: normalized };
          const nowIso = new Date().toISOString();
          if (normalized === 'delivered') patch.delivered_at = nowIso;
          if (normalized === 'read') { patch.read_at = nowIso; patch.delivered_at = nowIso; }
          await supabase.from('campaign_executions').update(patch).eq('id', exec.id);
          await supabase.rpc('recompute_campaign_metrics', { p_campaign_id: exec.campaign_id });
          logger.info('Campaign execution ack mapped', { execution: exec.id, status: normalized });
        }
      }
    }
  } catch (e) {
    logger.warn('Campaign ack mapping failed', { error: (e as Error).message });
  }
}

/**
 * V7: account_update — banimento/restrição/review da WABA inteira.
 * `entry.id` é o WABA id; resolvemos todas as instâncias daquele WABA.
 * Eventos típicos: ACCOUNT_RESTRICTION, ACCOUNT_VIOLATION, DISABLED_UPDATE,
 * ACCOUNT_REVIEW_UPDATE, ACCOUNT_UPDATE_BAN. Não confiamos numa lista fixa —
 * tratamos como restrição qualquer evento que cite ban/restrict/violat/disable.
 */
async function handleAccountUpdate(
  supabase: SupabaseClient,
  entry: any,
  value: any,
  logger: ReturnType<typeof createLogger>,
) {
  const wabaId: string | undefined = entry?.id;
  if (!wabaId) return;

  const event: string = String(value?.event || value?.decision || 'ACCOUNT_UPDATE');
  const lowered = event.toLowerCase();
  const restricted =
    /(ban|restrict|violat|disable|reject)/.test(lowered) ||
    !!value?.ban_info || (Array.isArray(value?.restriction_info) && value.restriction_info.length > 0);

  const { data: instances } = await supabase
    .from('whatsapp_instances')
    .select('id, tenant_id, name')
    .eq('provider', 'official')
    .filter('connection_config->>wabaId', 'eq', wabaId);

  if (!instances || instances.length === 0) {
    logger.warn('account_update: nenhuma instância para o WABA', { wabaId, event });
    return;
  }

  for (const inst of instances as Array<{ id: string; tenant_id: string; name: string }>) {
    await supabase
      .from('whatsapp_instances')
      .update({
        account_review_status: event,
        is_restricted: restricted,
        restriction_info: value,
        health_updated_at: new Date().toISOString(),
        ...(restricted ? { status: 'restricted' } : {}),
      })
      .eq('id', inst.id);

    logger.warn('account_update aplicado', { instance: inst.id, event, restricted });

    await notifyInstanceAdmins(
      supabase,
      inst,
      restricted ? 'Conta WhatsApp restrita pela Meta' : 'Atualização da conta WhatsApp (Meta)',
      restricted ? textoNumeroRestrito(inst.name) : textoContaDoNumeroMudou(inst.name),
      restricted ? 'error' : 'warning',
      { source: 'meta-webhook', kind: 'account_update', event },
    );
  }
}

/**
 * V7: phone_number_quality_update — green/yellow/red e mudança de tier.
 * `value.display_phone_number`, `value.event` (ex. ONBOARDING/UPGRADE/DOWNGRADE/
 * FLAGGED/UNFLAGGED), `value.current_limit`.
 */
async function handlePhoneQualityUpdate(
  supabase: SupabaseClient,
  value: any,
  logger: ReturnType<typeof createLogger>,
) {
  const phoneNumberId: string | undefined = value?.metadata?.phone_number_id;
  const display: string | undefined = value?.display_phone_number;
  const event: string = String(value?.event || '');
  const limit: string | undefined = value?.current_limit;
  const quality: string | undefined = value?.quality_rating || value?.current_quality_rating;

  let query = supabase
    .from('whatsapp_instances')
    .select('id, tenant_id, name')
    .eq('provider', 'official');
  query = phoneNumberId
    ? query.filter('connection_config->>phoneNumberId', 'eq', phoneNumberId)
    : query.eq('phone_number', display ?? '__none__');

  const { data: instance } = await query.maybeSingle();
  if (!instance) {
    logger.warn('phone_number_quality_update: instância não encontrada', { phoneNumberId, display });
    return;
  }

  const inst = instance as { id: string; tenant_id: string; name: string };
  const flagged = /(flag|downgrade)/i.test(event) || quality === 'RED';

  await supabase
    .from('whatsapp_instances')
    .update({
      ...(quality ? { quality_rating: quality } : {}),
      ...(limit ? { messaging_limit_tier: limit } : {}),
      health_updated_at: new Date().toISOString(),
    })
    .eq('id', inst.id);

  logger.info('phone_number_quality_update aplicado', { instance: inst.id, event, quality, limit });

  if (flagged) {
    await notifyInstanceAdmins(
      supabase,
      inst,
      'Qualidade do número WhatsApp caiu',
      textoQualidadeCaiu(inst.name, quality),
      'warning',
      { source: 'meta-webhook', kind: 'phone_number_quality_update', event, quality },
    );
  }
}

/**
 * Notifica o Gestor ativo da Loja dona do número, o Gerente ativo da Conta
 * dela e os Superadmins ativos, uma vez por pessoa (checkup C31; a regra mora
 * em _shared/aviso-do-numero-meta.ts).
 */
async function notifyInstanceAdmins(
  supabase: SupabaseClient,
  inst: { tenant_id: string },
  title: string,
  message: string,
  type: 'info' | 'success' | 'warning' | 'error',
  metadata: Record<string, unknown>,
) {
  try {
    const { data: loja } = await supabase
      .from('tenants')
      .select('parent_tenant_id')
      .eq('id', inst.tenant_id)
      .maybeSingle();
    const contaId = (loja as { parent_tenant_id: string | null } | null)?.parent_tenant_id ?? null;

    const { data: supers } = await supabase
      .from('profiles')
      .select('user_id, role, status, tenant_id')
      .eq('role', 'superadmin')
      .eq('status', 'active');
    const { data: daLoja } = await supabase
      .from('profiles')
      .select('user_id, role, status, tenant_id')
      .in('tenant_id', contaId ? [inst.tenant_id, contaId] : [inst.tenant_id])
      .in('role', ['gestor', 'gerente'])
      .eq('status', 'active');

    const userIds = quemRecebeAvisoDoNumero(
      [...(supers ?? []), ...(daLoja ?? [])] as PerfilParaAviso[],
      inst.tenant_id,
      contaId,
    );

    if (userIds.length === 0) return;
    const rows = userIds.map((uid) => ({ user_id: uid, title, message, type, metadata }));
    await supabase.from('notifications').insert(rows);
  } catch (e) {
    // Notificação é best-effort — nunca derrube o processamento do webhook.
  }
}

function extractMessageContent(msg: any): string {
  switch (msg.type) {
    case 'text':
      return msg.text?.body || '';
    case 'button':
      return msg.button?.text || '';
    case 'interactive': {
      const i = msg.interactive || {};
      return i.button_reply?.title || i.list_reply?.title || '';
    }
    case 'image':
      return `[Imagem]${msg.image?.caption ? ` ${msg.image.caption}` : ''}`;
    case 'video':
      return `[Vídeo]${msg.video?.caption ? ` ${msg.video.caption}` : ''}`;
    case 'audio':
      return '[Áudio]';
    case 'document':
      return `[Documento]${msg.document?.filename ? ` ${msg.document.filename}` : ''}`;
    case 'location':
      return '[Localização]';
    case 'sticker':
      return '[Sticker]';
    case 'reaction':
      return msg.reaction?.emoji || '';
    default:
      return '';
  }
}

/**
 * Best-guess file extension from a MIME type. Meta strips the codec suffix
 * (e.g. "audio/ogg; codecs=opus") on some payloads, so we split on ';' first.
 */
function extFromMime(mimeType: string | undefined): string {
  const base = (mimeType || '').split(';')[0].trim().toLowerCase();
  const map: Record<string, string> = {
    'audio/ogg': 'ogg',
    'audio/mpeg': 'mp3',
    'audio/mp4': 'm4a',
    'audio/aac': 'aac',
    'audio/amr': 'amr',
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'video/mp4': 'mp4',
    'video/3gpp': '3gp',
    'application/pdf': 'pdf',
  };
  if (map[base]) return map[base];
  // Fallback: take the sub-type after the slash, else "bin".
  const sub = base.split('/')[1];
  return sub && /^[a-z0-9]+$/.test(sub) ? sub : 'bin';
}

/**
 * Download an inbound media file from Meta and backfill the message row.
 *
 * Flow (SKILL.md §4.1/§4.2 + §10.6): resolve media_id -> signed URL -> bytes
 * (Bearer required on both calls), upload to the private `whatsapp-media` bucket,
 * then UPDATE the message (matched by wamid) with message_type + media_url. The
 * media_url is the storage PATH, never a URL: the inbox gets a 1-hour link per
 * viewer from the media-links function (docs/RUNBOOK_midia_privada.md). The
 * row was already inserted by process_incoming_message as a text placeholder;
 * we mirror the ad_referral follow-up pattern instead of touching the RPC.
 */
async function persistIncomingMedia(
  supabase: SupabaseClient,
  instance: {
    id: string;
    tenant_id: string;
    provider?: string;
    instance_key?: string;
    connection_config?: Record<string, any>;
  },
  msg: any,
  wamid: string,
  logger: ReturnType<typeof createLogger>,
): Promise<void> {
  const descriptor = msg[msg.type] || {};
  const mediaId: string | undefined = descriptor.id;
  if (!mediaId) {
    logger.warn('Meta media message without media_id', { type: msg.type, id: wamid });
    return;
  }

  // Conversão só de tipo: no Meta o instance_key só aparece em mensagem de erro.
  const provider = await ProviderFactory.getProvider(instance as Parameters<typeof ProviderFactory.getProvider>[0], supabase) as MetaProvider;

  // 1) media_id -> signed URL, 2) signed URL -> bytes (both need the Bearer).
  const { url: signedUrl, mimeType } = await provider.getMediaUrl(mediaId);
  const { bytes, contentType } = await provider.downloadMedia(signedUrl);
  // Strip codec params (e.g. "audio/ogg; codecs=opus") — the bucket's
  // allowed_mime_types check matches the base type exactly, even for service role.
  const effectiveMime = (mimeType || contentType || '').split(';')[0].trim() || 'application/octet-stream';

  // Store under <tenant_id>/inbound/<wamid>.<ext>. media-links only signs this
  // path for the inbound message whose wamid it carries.
  const ext = extFromMime(effectiveMime);
  const path = `${instance.tenant_id}/inbound/${wamid}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from('whatsapp-media')
    .upload(path, bytes, { contentType: effectiveMime, upsert: true });
  if (uploadError) {
    throw new Error(`Storage upload failed: ${uploadError.message}`);
  }

  const { error: updateError } = await supabase
    .from('messages')
    .update({ message_type: msg.type, media_url: path })
    .eq('evolution_message_id', wamid)
    .eq('direction', 'inbound');
  if (updateError) {
    throw new Error(`Message media_url update failed: ${updateError.message}`);
  }

  logger.info('Meta inbound media stored', { id: wamid, type: msg.type, mime: effectiveMime });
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
  logger: ReturnType<typeof createLogger>,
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
