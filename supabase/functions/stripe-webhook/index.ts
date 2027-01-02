import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.121.0'
import Stripe from 'npm:stripe@14.14.0'
import { syncSubscriptionFromEvent } from '../_shared/stripe-webhook-sync.ts'
import type { TenantBillingRow } from '../_shared/subscription-state.ts'
import { recordChargeFromEvent, type ChargeRow } from '../_shared/billing-charges.ts'
import { avisarFalhaDoWebhook, type FalhaDoWebhook } from '../_shared/alerta-webhook-stripe.ts'
import { sendViaResend } from '../_shared/report-core.ts'
import {
  ENV_NOTA_LIGADA,
  ENV_PRECO_MARCA,
  ENV_PRODUTO_CONTA,
  revendaDoEvento,
  tratarEventoDaRevenda,
} from '../_shared/revenda-cobranca.ts'
import { agentesIaNoWebhook } from '../_shared/agentes-ia-addon.ts'
import { boletoNoWebhook, type BoletoGravado } from '../_shared/boleto.ts'
import type { BillingDetailsRow } from '../_shared/billing-details.ts'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2024-12-18.acacia' as Stripe.LatestApiVersion,
  httpClient: Stripe.createFetchHttpClient(),
});

const cryptoProvider = Stripe.createSubtleCryptoProvider();

// A fatura só traz as 10 primeiras linhas, e as do gasto com a IA (uma por Loja)
// podem empurrar o plano para fora: aqui vêm todas (até 100).
async function faturaInteira(id: string) {
  const fatura = await stripe.invoices.retrieve(id);
  if (fatura.lines?.has_more) fatura.lines = await stripe.invoices.listLineItems(id, { limit: 100 });
  return fatura;
}

const SLOT_PRICE = Deno.env.get('STRIPE_PRICE_STORE_SLOT') ?? '';
// Produto 'Atendente extra' (reconhecido pelo PRODUTO, não pelo preço). Vazio = não mexe.
const ATTENDANT_PRODUCT = Deno.env.get('STRIPE_PRODUCT_ATTENDANT') ?? '';
// Produto 'API e integrações' (reconhecido pelo PRODUTO). Vazio = não mexe.
const API_PRODUCT = Deno.env.get('STRIPE_PRODUCT_API') ?? '';

// Sem CORS (S20, checkup 2026-12): quem chama é o servidor do Stripe, nunca um
// navegador. Era "*".

const COLUNAS_DA_CONTA = 'id, kind, subscription_id, subscription_status';

// Aviso ao superadmin quando este webhook responde erro (sino + email, no máximo
// um a cada 30 min; migração 20261110000001). Nunca muda a resposta ao Stripe e
// espera no máximo 4 s.
async function avisarSuperadmin(falha: FalhaDoWebhook): Promise<void> {
  const url = Deno.env.get('SUPABASE_URL')
  const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !chave) return
  const admin = createClient(url, chave, { auth: { persistSession: false } })
  const aviso = avisarFalhaDoWebhook({
    rpc: (fn, args) => admin.rpc(fn, args),
    getEnv: (n) => Deno.env.get(n),
    enviar: (o) => sendViaResend(o),
    log: (nivel, msg) => (nivel === 'error' ? console.error(msg) : nivel === 'warn' ? console.warn(msg) : console.log(msg)),
  }, falha)
  await Promise.race([aviso, new Promise((r) => setTimeout(r, 4000))])
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 405 })
  }

  const signature = req.headers.get('Stripe-Signature')

  if (!signature) {
    return new Response('Webhook Error: Missing Stripe-Signature', { status: 400 })
  }

  const body = await req.text()
  const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET')

  if (!webhookSecret) {
      console.error("Missing STRIPE_WEBHOOK_SECRET configuration");
      await avisarSuperadmin({ tipo: 'sem_segredo' });
      return new Response("Configuration Error", { status: 500 });
  }

  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature,
      webhookSecret,
      undefined,
      cryptoProvider
    );
  } catch (err) {
    console.error(`Webhook signature verification failed: ${err.message}`)
    await avisarSuperadmin({ tipo: 'assinatura' })
    return new Response(`Webhook Error: ${err.message}`, { status: 400 })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  console.log(`Processing event: ${event.type} [${event.id}]`)

  // Idempotencia. O Stripe reenvia o mesmo evento quando a resposta demora ou
  // falha. Como o handler DERIVA tudo da assinatura, reprocessar seria
  // inofensivo; a guarda evita o trabalho e mantem o log honesto.
  const { data: jaProcessado } = await supabase
    .from('stripe_webhook_logs')
    .select('id')
    .eq('stripe_event_id', event.id)
    .maybeSingle();

  if (jaProcessado) {
    console.log(`Evento ${event.id} ja processado; ignorando reenvio.`)
    return new Response(JSON.stringify({ received: true, duplicate: true }), {
      headers: { 'Content-Type': 'application/json' },
      status: 200,
    })
  }

  // Revenda (F4, só no projeto de teste por enquanto): evento de um cliente do
  // Stripe que é Revenda segue o caminho dela e NUNCA o das Contas. Sem as
  // tabelas da Revenda (ou com o banco fora), a consulta falha em silêncio e
  // só a metadata decide: evento de Conta segue o caminho de sempre, intocado.
  const revendaId = await revendaDoEvento(event, async (cliente) => {
    const { data, error } = await supabase
      .from('revenda_assinaturas').select('revenda_id').eq('stripe_customer_id', cliente).maybeSingle();
    if (error) throw new Error(error.message);
    return (data?.revenda_id as string | undefined) ?? null;
  }, (m) => console.warn(m));

  if (revendaId) {
    try {
      // Agentes de IA: o produto, para o texto da nota. Banco sem a fase 5: não há.
      const { data: ia, error: erroIa } = await supabase.from('agentes_ia_plataforma').select('stripe_produto_id').maybeSingle();
      if (erroIa && !['42703', '42P01', 'PGRST205'].includes(erroIa.code)) throw erroIa;
      let faturaLida: Record<string, unknown> | null = null;
      const r = await tratarEventoDaRevenda(event, revendaId, {
        produtoAgentesIa: (ia?.stripe_produto_id as string | null | undefined) ?? null,
        retrieveInvoice: async (id) => {
          const f = await faturaInteira(id) as unknown as Record<string, unknown>;
          faturaLida = f;
          return f;
        },
        retrieveSubscription: async (id) => {
          try {
            return await stripe.subscriptions.retrieve(id);
          } catch (e) {
            if ((e as { code?: string })?.code === 'resource_missing') return null;
            throw e;
          }
        },
        assinaturaGravada: async (id) => {
          const { data, error } = await supabase
            .from('revenda_assinaturas').select('stripe_subscription_id').eq('revenda_id', id).maybeSingle();
          if (error) throw error;
          return data ?? null;
        },
        atualizarAssinatura: async (id, atual, patch) => {
          const q = supabase.from('revenda_assinaturas').update(patch).eq('revenda_id', id);
          const { error } = await (atual ? q.eq('stripe_subscription_id', atual) : q.is('stripe_subscription_id', null));
          if (error) throw error;
        },
        gravarFatura: async (linha) => {
          const { error } = await supabase.from('revenda_faturas').upsert(linha, { onConflict: 'stripe_invoice_id' });
          if (error) throw error;
        },
        dadosFiscais: async (id) => {
          const { data, error } = await supabase
            .from('revenda_dados_fiscais')
            .select('person_type, tax_id, legal_name, cep, street, number, complement, district, city, city_ibge_code, state, invoice_email')
            .eq('revenda_id', id).maybeSingle();
          if (error) throw error;
          return data ?? null;
        },
        definirPagamento: async (id, situacao, desde) => {
          const { error } = await supabase.rpc('revenda_definir_pagamento', {
            p_revenda_id: id, p_situacao: situacao, p_em_atraso_desde: desde, p_origem: 'stripe',
          });
          if (error) throw error;
        },
        produtoConta: Deno.env.get(ENV_PRODUTO_CONTA) ?? '',
        precoMarca: Deno.env.get(ENV_PRECO_MARCA) ?? '',
        notaLigada: Deno.env.get(ENV_NOTA_LIGADA) === '1',
        agora: () => new Date(),
      });
      // As linhas "Uso do Agente de IA" das Contas dela, quando a fatura é paga.
      await agentesIaNoWebhook({ fatura: faturaLida }, {
        produtoId: async () => null,
        sincronizar: async () => undefined,
        linhasDaFatura: async (id) => (await stripe.invoices.listLineItems(id, { limit: 100 })).data,
        marcarPagos: async (ids, invoiceId) => {
          const { data, error } = await supabase.rpc('agentes_ia_uso_pago', { p_ids: ids, p_fatura: invoiceId });
          if (error) throw error;
          return Number(data) || 0;
        },
      });
      console.log(`Revenda ${r.revendaId}: fatura ${r.fatura ?? '-'} (${r.situacaoDaFatura ?? '-'}), assinatura ${r.situacaoDaAssinatura ?? '-'}, pagamento: ${r.pagamento.mudar ?? `sem mudança (${r.pagamento.motivo})`}`)
    } catch (err) {
      console.error(`Erro no evento ${event.id} da Revenda: ${(err as Error).message}`)
      await avisarSuperadmin({ tipo: 'processamento', evento: event.type })
      return new Response(`Error processing webhook: revenda: ${(err as Error).message}`, { status: 500 })
    }
    const { error: logError } = await supabase.from('stripe_webhook_logs').insert({
      stripe_event_id: event.id,
      event_type: event.type,
      payload: event.data.object,
      processed: true,
    });
    if (logError) console.error("Error logging webhook:", logError);
    return new Response(JSON.stringify({ received: true, revenda: true }), {
      headers: { 'Content-Type': 'application/json' },
      status: 200,
    })
  }

  // Três trabalhos independentes por evento: o estado da assinatura na Conta
  // (o de sempre, intocado), o registro da cobrança (nota fiscal, parte 1) e os
  // Agentes de IA. Um não impede o outro; se qualquer um falhar, a resposta é
  // 500 e o Stripe reenvia — os três são idempotentes.
  const falhas: string[] = []
  // O que os dois primeiros leram no Stripe, para o terceiro não ler de novo.
  const visto: { contaId?: string | null; assinatura?: unknown; fatura?: unknown } = {}

  try {
    // Todo evento de assinatura -- checkout, customer.subscription.* e
    // invoice.* -- vira "releia a assinatura e copie o estado de agora para a
    // Conta". O status que o evento carrega nao e usado: ele e uma foto do
    // passado, pode chegar fora de ordem, e a fatura de R$ 0 do inicio do
    // teste gratis marcaria o teste como pago. Ver _shared/subscription-state.ts.
    const outcome = await syncSubscriptionFromEvent(event, {
      retrieveSubscription: async (id) => (visto.assinatura = await stripe.subscriptions.retrieve(id)),
      loadTenantById: async (id) => {
        const { data, error } = await supabase
          .from('tenants').select(COLUNAS_DA_CONTA).eq('id', id).maybeSingle();
        // id que nao e uuid (o referral do Rewardful no client_reference_id)
        // volta erro de sintaxe: e so "nao e Conta nenhuma".
        if (error) {
          console.warn(`Conta ${id} nao consultada: ${error.message}`);
          return null;
        }
        return (data as TenantBillingRow | null) ?? null;
      },
      loadTenantBySubscriptionId: async (subscriptionId) => {
        const { data, error } = await supabase
          .from('tenants').select(COLUNAS_DA_CONTA).eq('subscription_id', subscriptionId).limit(1);
        if (error) throw error;
        return (data?.[0] as TenantBillingRow | undefined) ?? null;
      },
      updateTenant: async (tenantId, patch) => {
        const { error } = await supabase.from('tenants').update(patch).eq('id', tenantId);
        if (error) {
          console.error("Error updating tenant:", error);
          throw error;
        }
      },
      slotPriceId: SLOT_PRICE,
      attendantProductId: ATTENDANT_PRODUCT,
      apiProductId: API_PRODUCT,
      now: () => new Date(),
    });

    switch (outcome.result) {
      case 'written':
        visto.contaId = outcome.tenantId
        console.log(`Conta ${outcome.tenantId}: assinatura ${outcome.subscriptionId} -> ${outcome.status} (${outcome.action}, vagas extras: ${outcome.patch.store_slots_extra ?? 'inalterado'}, atendentes extras: ${outcome.patch.atendentes_extra_cobrados ?? 'inalterado'}, cancela: ${outcome.patch.subscription_will_cancel})`)
        break;
      case 'ignored':
        // other_subscription com as DUAS assinaturas vivas e cobranca em
        // dobro: a trava de checkout duplicado existe para isso nao acontecer.
        console.warn(`Assinatura ${outcome.subscriptionId} (${outcome.status}) NAO gravada na Conta ${outcome.tenantId}: ${outcome.reason}`)
        break;
      case 'no_tenant':
        console.warn(`Assinatura ${outcome.subscriptionId} (${outcome.status}) sem Conta correspondente.`)
        break;
      default:
        break;
    }
  } catch (err) {
    console.error(`Erro na assinatura do evento ${event.id}: ${err.message}`)
    falhas.push(`assinatura: ${err.message}`)
  }

  try {
    // Toda fatura paga vira uma linha de billing_charges (uma por fatura) e
    // todo reembolso é anotado nela. Ver _shared/billing-charges.ts.
    const cobranca = await recordChargeFromEvent(event, {
      retrieveInvoice: async (id) => (visto.fatura = await faturaInteira(id)),
      retrieveCharge: (id) => stripe.charges.retrieve(id, { expand: ['refunds'] }),
      loadAccountBySubscriptionId: async (subscriptionId) => {
        const { data, error } = await supabase
          .from('tenants').select('id').eq('subscription_id', subscriptionId).eq('kind', 'account').limit(1);
        if (error) throw error;
        return (data?.[0]?.id as string | undefined) ?? null;
      },
      loadAccountById: async (id) => {
        const { data, error } = await supabase
          .from('tenants').select('id').eq('id', id).eq('kind', 'account').maybeSingle();
        // id que nao e uuid: "nao e Conta nenhuma", como no loadTenantById acima.
        if (error) return null;
        return (data?.id as string | undefined) ?? null;
      },
      loadAccountByCustomerId: async (customerId) => {
        const { data, error } = await supabase
          .from('tenants').select('id').eq('stripe_customer_id', customerId).eq('kind', 'account').limit(1);
        if (error) throw error;
        return (data?.[0]?.id as string | undefined) ?? null;
      },
      insertChargeIfNew: async (row: ChargeRow) => {
        const { data, error } = await supabase
          .from('billing_charges')
          .upsert(row, { onConflict: 'stripe_invoice_id', ignoreDuplicates: true })
          .select('id');
        if (error) throw error;
        return (data?.length ?? 0) > 0 ? 'inserted' : 'exists';
      },
      findInvoiceIdByCharge: async (chargeId, paymentIntentId) => {
        const filtro = paymentIntentId
          ? `stripe_charge_id.eq.${chargeId},stripe_payment_intent_id.eq.${paymentIntentId}`
          : `stripe_charge_id.eq.${chargeId}`;
        const { data, error } = await supabase
          .from('billing_charges').select('stripe_invoice_id').or(filtro).limit(1);
        if (error) throw error;
        return (data?.[0]?.stripe_invoice_id as string | undefined) ?? null;
      },
      updateRefund: async (invoiceId, patch) => {
        const { data, error } = await supabase
          .from('billing_charges')
          .update({ ...patch, updated_at: new Date().toISOString() })
          .eq('stripe_invoice_id', invoiceId)
          .select('id');
        if (error) throw error;
        return data?.length ?? 0;
      },
    });

    switch (cobranca.result) {
      case 'recorded':
        console.log(`Cobranca ${cobranca.invoiceId} gravada (Conta ${cobranca.tenantId ?? 'nao identificada'}, ${cobranca.row.amount_paid_cents} centavos, nota: ${cobranca.row.nota_status})`)
        break;
      case 'already_recorded':
        console.log(`Cobranca ${cobranca.invoiceId} ja estava gravada.`)
        break;
      case 'not_paid':
        console.log(`Fatura ${cobranca.invoiceId} nao esta paga (${cobranca.status}); nada gravado.`)
        break;
      case 'refund_recorded':
        console.log(`Reembolso da cobranca ${cobranca.chargeId} gravado na fatura ${cobranca.invoiceId}: ${cobranca.patch.amount_refunded_cents} centavos.`)
        break;
      case 'refund_without_invoice':
        console.warn(`Reembolso da cobranca ${cobranca.chargeId} sem fatura correspondente; nada gravado.`)
        break;
      default:
        break;
    }
  } catch (err) {
    console.error(`Erro ao gravar a cobranca do evento ${event.id}: ${err.message}`)
    falhas.push(`cobranca: ${err.message}`)
  }

  try {
    // Agentes de IA: o complemento está na assinatura? A fatura paga tem a
    // linha do gasto repassado? Ver _shared/agentes-ia-addon.ts.
    const ia = await agentesIaNoWebhook(visto, {
      produtoId: async () => {
        const { data, error } = await supabase.from('agentes_ia_plataforma').select('stripe_produto_id').maybeSingle();
        if (error) throw error;
        return (data?.stripe_produto_id as string | null | undefined) ?? null;
      },
      sincronizar: async (contaId, cobrado) => {
        const { error } = await supabase.rpc('agentes_ia_complemento_sincronizar', { p_conta: contaId, p_cobrado: cobrado });
        if (error) throw error;
      },
      linhasDaFatura: async (id) => (await stripe.invoices.listLineItems(id, { limit: 100 })).data,
      marcarPagos: async (ids, invoiceId) => {
        const { data, error } = await supabase.rpc('agentes_ia_uso_pago', { p_ids: ids, p_fatura: invoiceId });
        if (error) throw error;
        return Number(data) || 0;
      },
    });
    if (ia.cobrado !== undefined) console.log(`Conta ${visto.contaId}: complemento Agentes de IA ${ia.cobrado ? 'cobrado' : 'fora da assinatura'}.`)
    if (ia.pagos) console.log(`Agentes de IA: ${ia.pagos} linha(s) de uso pagas.`)
  } catch (err) {
    console.error(`Erro nos Agentes de IA do evento ${event.id}: ${err.message}`)
    falhas.push(`agentes_ia: ${err.message}`)
  }

  try {
    // Boleto (sessão 2): só assinatura marcada metadata.forma = 'boleto'. Gera
    // o boleto da renovação, grava a fatura em public.boletos (pagar libera a
    // Conta na hora) e passa a assinatura para fatura enviada depois da
    // primeira paga. Cartão sai na primeira pergunta. Ver _shared/boleto.ts.
    const b = await boletoNoWebhook(event, visto, {
      stripe,
      contaDaAssinatura: async (subscriptionId, metadataTenant) => {
        const { data, error } = await supabase
          .from('tenants').select('id').eq('subscription_id', subscriptionId).eq('kind', 'account').limit(1);
        if (error) throw error;
        if (data?.[0]?.id) return data[0].id as string;
        if (!metadataTenant) return null;
        const { data: m, error: e2 } = await supabase
          .from('tenants').select('id').eq('id', metadataTenant).eq('kind', 'account').maybeSingle();
        if (e2) return null;
        return (m?.id as string | undefined) ?? null;
      },
      dadosDaNota: async (contaId) => {
        const { data, error } = await supabase
          .from('tenant_billing_details')
          .select('person_type, tax_id, legal_name, cep, street, number, complement, district, city, city_ibge_code, state, invoice_email, cpf_cidade_confirmada_em')
          .eq('tenant_id', contaId).maybeSingle();
        if (error) throw error;
        return (data as BillingDetailsRow | null) ?? null;
      },
      boletoDaFatura: async (invoiceId) => {
        const { data, error } = await supabase.from('boletos').select('geracoes, vence_em').eq('stripe_invoice_id', invoiceId).maybeSingle();
        if (error) throw error;
        return (data as { geracoes: number; vence_em: string } | null) ?? null;
      },
      gravar: async (linha) => {
        const { data, error } = await supabase.rpc('boleto_gravar', linha);
        if (error) throw error;
        return data as BoletoGravado;
      },
      recusasDaFatura: async (invoiceId) => {
        const { count, error } = await supabase.from('boleto_recusas').select('id', { count: 'exact', head: true }).eq('stripe_invoice_id', invoiceId);
        if (error) throw error;
        return count ?? 0;
      },
      registrarRecusa: async (linha) => {
        const { error } = await supabase.rpc('boleto_recusa_registrar', linha);
        if (error) throw error;
      },
      agora: () => new Date(),
    })
    if (b.resultado === 'feito') {
      console.log(`Boleto: Conta ${b.conta}, assinatura ${b.assinatura}${b.faturaEnviada ? ', passou para fatura enviada' : ''}${b.gerado ? ', boleto gerado' : ''}${b.recusado ? ', boleto RECUSADO pelo Stripe (dado do pagador)' : ''}${b.linha ? `, fatura ${b.linha.stripe_invoice_id} ${b.linha.situacao} (geracao ${b.linha.geracoes})` : ''}`)
    } else if (b.resultado === 'sem_conta') {
      console.warn(`Boleto: assinatura ${b.assinatura} sem Conta correspondente.`)
    }
  } catch (err) {
    // Sem a mensagem do Stripe no log: ela pode repetir dado do pagador.
    const e = err as { type?: unknown; code?: unknown; message?: unknown }
    console.error(`Erro no boleto do evento ${event.id}: ${e?.type ? `${e.type} ${e.code ?? ''}` : String(e?.message ?? err)}`)
    falhas.push('boleto')
  }

  if (falhas.length) {
    // Sem log do evento: o reenvio do Stripe precisa passar pela guarda acima.
    await avisarSuperadmin({ tipo: 'processamento', evento: event.type })
    return new Response(`Error processing webhook: ${falhas.join(' | ')}`, { status: 500 })
  }

  try {
    // Log event to DB
    const { error: logError } = await supabase.from('stripe_webhook_logs').insert({
        stripe_event_id: event.id,
        event_type: event.type,
        payload: event.data.object,
        processed: true
    });
    
    if (logError) console.error("Error logging webhook:", logError);

    return new Response(JSON.stringify({ received: true }), {
      headers: { 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (err) {
    console.error(`Error processing webhook: ${err.message}`)
    await avisarSuperadmin({ tipo: 'processamento', evento: event.type })
    return new Response(`Error processing webhook: ${err.message}`, { status: 500 })
  }
})
