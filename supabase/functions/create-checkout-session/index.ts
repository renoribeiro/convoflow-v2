import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";
import Stripe from "npm:stripe@14.14.0";
import { can, CAPABILITY_DENIAL_MESSAGES, statusDenialMessage } from "../_shared/capabilities.ts";
import { checkoutBlockReason, trialDaysForCheckout } from "../_shared/subscription-state.ts";
import {
  ATTENDANT_PRODUCT_ENV,
  decideCheckoutAttendants,
  grantedAttendants,
  type PriceLike,
} from "../_shared/attendant-billing.ts";
import {
  BILLING_DETAILS_MISSING_MESSAGE,
  billingDetailsMissing,
  stripeCustomerUpdate,
  type BillingDetailsRow,
} from "../_shared/billing-details.ts";
import { clienteDaConta, naoExiste } from "../_shared/stripe-cliente.ts";
import { MSG_PRIMEIRO_EM_ABERTO } from "../_shared/boleto.ts";
import { conferirAntesDeAssinarDeNovo, portaDoStripe } from "../_shared/assinatura-viva.ts";
import { corsDaOrigem } from "../_shared/validation.ts";
import { enderecoDeRetorno } from "../_shared/endereco-de-retorno.ts";

// =============================================================================
// create-checkout-session
// -----------------------------------------------------------------------------
// Cria uma sessão de Stripe Checkout (assinatura mensal recorrente) para a
// Conta Gerente do usuário autenticado. Padronizado em ENV secrets:
//   - STRIPE_SECRET_KEY        → chave secreta (sk_test_/sk_live_)
//   - STRIPE_PRICE_GERENTE     → Price recorrente da conta Gerente, R$ 499,90/mês
//                                (inclui 5 lojas). Fallback: STRIPE_PRICE_ID (legado).
//   - STRIPE_PRICE_STORE_SLOT  → Price recorrente de loja extra, R$ 99,90/mês
//                                (quantidade = nº de lojas extras). Opcional.
//   - STRIPE_PRODUCT_ATTENDANT → produto "Atendente extra". A Conta que já tem
//                                vagas extras de atendente (dadas pelo superadmin
//                                antes de assinar) leva o item junto, ao preço
//                                dela (tenants.atendente_extra_price_id).
//   - APP_URL: não é mais lida (S20). O retorno do checkout é sempre o nosso
//     endereço: _shared/endereco-de-retorno.ts
//
// O corpo da requisição aceita { extraSlots?: number } para já contratar lojas
// extras junto da conta. O preço é sempre fixado no servidor (env).
//
// Segurança:
//   - O tenant_id NÃO vem do browser: é resolvido no servidor a partir do
//     profiles do usuário logado. Assim ninguém paga por outra Conta.
//   - O Price também é fixado no servidor (env), então o cliente não troca o preço.
//   - O tenant_id vai no metadata da sessão E da assinatura — o stripe-webhook
//     acha a Conta por ele. O client_reference_id ficou para o Rewardful.
//
// Teste grátis (2026-09-26): a PRIMEIRA assinatura da Conta começa com
// TRIAL_DAYS dias de teste, com o cartão cadastrado no checkout; no fim do
// teste o Stripe cobra o plano. Conta que já assinou antes não ganha outro
// teste (ver trialDaysForCheckout). O cliente do Stripe é UM por Conta, criado
// aqui na primeira vez e reaproveitado depois (tenants.stripe_customer_id).
//
// Nota fiscal, parte 1 (2026-10-13): sem os "Dados para a nota fiscal" da
// Conta (tenant_billing_details: CPF/CNPJ, nome, endereço, e-mail) o checkout
// é recusado com 422 — a tela também trava o botão, mas quem decide é aqui.
// Com eles, nome, e-mail e endereço vão para o cliente do Stripe e o
// documento vai SÓ no metadata do cliente (ver _shared/billing-details.ts).
// =============================================================================

// CORS pela origem de quem chama (S20, checkup 2026-12). Era "*".
serve(async (req) => {
  const corsHeaders = await corsDaOrigem(req.headers.get("origin"));
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");
    // Price da conta Gerente (R$ 499,90/mês). Fallback ao nome legado durante a transição.
    const gerentePrice = Deno.env.get("STRIPE_PRICE_GERENTE") ?? Deno.env.get("STRIPE_PRICE_ID");
    // Price de loja extra (R$ 99,90/mês). Opcional — só necessário se comprar slots extras.
    const slotPrice = Deno.env.get("STRIPE_PRICE_STORE_SLOT");

    if (!stripeSecret || !gerentePrice) {
      console.error("Missing STRIPE_SECRET_KEY or STRIPE_PRICE_GERENTE");
      return new Response(
        JSON.stringify({ error: "Cobrança ainda não configurada." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Lojas extras opcionais (0..100) + referral do Rewardful. O corpo pode vir vazio.
    let extraSlots = 0;
    let referral: string | undefined;
    try {
      const parsed = await req.clone().json();
      extraSlots = Math.max(0, Math.min(100, Math.floor(Number(parsed?.extraSlots) || 0)));
      if (parsed?.referral && typeof parsed.referral === "string") referral = parsed.referral;
    } catch {
      // sem corpo / corpo inválido → sem lojas extras
    }
    if (extraSlots > 0 && !slotPrice) {
      return new Response(
        JSON.stringify({ error: "Compra de lojas extras ainda não configurada." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---- Autenticação: resolve o usuário a partir do JWT ----
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const token = authHeader.replace("Bearer ", "");

    const {
      data: { user },
      error: userError,
    } = await createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
    ).auth.getUser(token);

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ---- Resolve o tenant do usuário no servidor (service role) ----
    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("tenant_id, role, status, capabilities")
      .eq("user_id", user.id)
      .single();

    if (profileError || !profile?.tenant_id) {
      console.error("Could not resolve tenant for user", user.id, profileError);
      return new Response(
        JSON.stringify({ error: "Conta não encontrada para este usuário." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Conta parada não contrata plano.
    if (profile.status !== "active") {
      return new Response(
        JSON.stringify({ error: statusDenialMessage(profile.status as string) }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // `billing.manage`, NÃO `billing.view`. Nega o atendente, que é quem
    // realmente não pode contratar nada.
    //
    // ATENÇÃO — o motivo original desta escolha caducou. Ela existia porque
    // "quem assina o plano de uma Loja é o próprio GESTOR". Desde 2026-08-18
    // isso não é mais verdade: só a Conta assina, e a Loja herda o acesso dela
    // (ver a trava de `kind` logo abaixo, que é quem barra o gestor hoje).
    // A capability foi mantida como está de propósito: trocar por billing.view
    // é mudança de comportamento em cima do fluxo de pagamento, e o gestor já
    // não passa da trava de `kind` de qualquer jeito.
    if (!can(profile.role as string, "billing.manage", profile.capabilities as Record<string, unknown> | null)) {
      return new Response(
        JSON.stringify({ error: CAPABILITY_DENIAL_MESSAGES["billing.manage"] }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const tenantId = profile.tenant_id as string;

    // Já assinante? Evita checkout duplicado.
    const { data: tenant } = await admin
      .from("tenants")
      .select("name, kind, subscription_id, subscription_status, stripe_customer_id, atendente_extra_price_id, revenda_id")
      .eq("id", tenantId)
      .maybeSingle();

    // -------------------------------------------------------------------
    // Só a CONTA assina.
    //
    // `profile.tenant_id` de um gestor é uma LOJA. Sem esta trava, o checkout
    // dele gravaria subscription_id/subscription_status numa linha de Loja —
    // e desde que o acesso passou a ser herdado da Conta
    // (tenant_access_state, migração 20260818000001) essa assinatura não
    // liberaria nem a própria Loja: quem é lido é o pai. Seria dinheiro
    // cobrado sem acesso entregue.
    //
    // A capability continua sendo `billing.manage` logo acima: ela nega o
    // atendente. Esta checagem é a que decide QUAL tenant pode assinar.
    // Tenant não encontrado também cai aqui, em vez de virar checkout órfão.
    // -------------------------------------------------------------------
    if (tenant?.kind !== "account") {
      return new Response(
        JSON.stringify({
          error:
            "O plano é contratado pela Conta, não pela Loja. Fale com o Gerente responsável pela sua Conta para assinar.",
        }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Conta de cliente de Revenda (F6): não tem assinatura própria. Ela
    // funciona enquanto a Revenda paga; cobrar aqui seria cobrar duas vezes.
    if (tenant.revenda_id) {
      return new Response(
        JSON.stringify({
          error:
            "Esta Conta não tem assinatura própria: o acesso é da empresa que contratou o sistema para você. Fale com o suporte dela.",
          code: "conta_de_revenda",
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Qualquer assinatura que libera o sistema (ativa, em teste ou com
    // pagamento pendente) barra um segundo checkout: ele criaria uma SEGUNDA
    // assinatura cobrando em paralelo. Antes só 'active' barrava.
    const bloqueio = checkoutBlockReason(tenant.subscription_status as string | null);
    if (bloqueio) {
      return new Response(
        JSON.stringify({ error: bloqueio }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Boleto da assinatura em aberto (sessão 2 do boleto): pagar no cartão
    // agora criaria uma segunda assinatura, e o boleto ainda pode ser pago.
    // Sem resposta do banco, segue como antes: o cartão não para por isto.
    const { data: primeiroBoleto, error: boletoError } = await admin
      .from("boletos")
      .select("stripe_invoice_id")
      .eq("tenant_id", tenantId)
      .eq("primeira", true)
      .eq("situacao", "aberto")
      .limit(1);
    if (boletoError) console.error("Falha ao conferir boleto em aberto:", boletoError.code);
    else if ((primeiroBoleto ?? []).length > 0) {
      return new Response(
        JSON.stringify({ error: MSG_PRIMEIRO_EM_ABERTO, code: "boleto_em_aberto" }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---- Dados para a nota fiscal (obrigatórios para assinar) ----
    // Lidos com a chave de serviço; a linha já foi validada pelo gatilho do
    // banco ao ser gravada. Nada daqui vai para log.
    const { data: dadosFiscais, error: dadosFiscaisError } = await admin
      .from("tenant_billing_details")
      .select("person_type, tax_id, legal_name, cep, street, number, complement, district, city, city_ibge_code, state, invoice_email, cpf_cidade_confirmada_em")
      .eq("tenant_id", tenantId)
      .maybeSingle();
    if (dadosFiscaisError) {
      console.error("Falha ao ler os dados para a nota fiscal:", dadosFiscaisError.code);
      return new Response(
        JSON.stringify({ error: "Não foi possível conferir os dados para a nota fiscal. Tente de novo em alguns minutos." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    if (billingDetailsMissing(dadosFiscais as BillingDetailsRow | null).length > 0) {
      return new Response(
        JSON.stringify({ error: BILLING_DETAILS_MISSING_MESSAGE, code: "billing_details_missing" }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ---- URLs de retorno: só o nosso endereço (S20) ----
    // Antes valia a origem de quem chamou: outro site, com a sessão da pessoa,
    // faria o Stripe devolvê-la para ele. Origem fora da lista = o site no www.
    const origin = enderecoDeRetorno(req.headers.get("origin"));
    const successUrl = `${origin}/dashboard/settings?checkout=success`;
    const cancelUrl = `${origin}/dashboard/settings?checkout=cancel`;

    // ---- Cria a sessão de Checkout ----
    const stripe = new Stripe(stripeSecret, {
      apiVersion: "2024-12-18.acacia" as Stripe.LatestApiVersion,
      httpClient: Stripe.createFetchHttpClient(),
    });

    // ---- Atendentes extras que a Conta já tem ----
    // Vagas dadas pelo superadmin antes de a Conta assinar (acesso manual)
    // entram na assinatura, ao preço da Conta. Sem produto ou sem preço válido
    // o checkout não sai: vaga extra de graça numa assinatura paga não é opção.
    // Antes de criar o cliente no Stripe, para uma recusa não deixar nada.
    const attendantProduct = Deno.env.get(ATTENDANT_PRODUCT_ENV)?.trim() || null;
    const concedidos = await grantedAttendants(admin, tenantId);
    const attendantPriceId = (tenant.atendente_extra_price_id as string | null) ?? null;
    let attendantPrice: PriceLike | null = null;
    if (concedidos > 0 && attendantProduct && attendantPriceId) {
      try {
        attendantPrice = await stripe.prices.retrieve(attendantPriceId);
      } catch (err) {
        if (!naoExiste(err)) throw err;
      }
    }
    const atendentes = decideCheckoutAttendants({
      concedidos,
      productId: attendantProduct,
      priceId: attendantPriceId,
      price: attendantPrice,
      tenantId,
    });
    if (atendentes.kind === "blocked") {
      console.warn("checkout recusado por atendentes extras:", tenantId, atendentes.reason);
      return new Response(
        JSON.stringify({ error: atendentes.error }),
        { status: atendentes.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const customerId = await clienteDaConta(stripe, admin, {
      tenantId,
      nome: (tenant.name as string | null) ?? null,
      email: user.email ?? null,
      atual: (tenant.stripe_customer_id as string | null) ?? null,
    });

    // Nunca uma segunda assinatura com a primeira viva no Stripe (a linha da
    // Conta pode estar atrasada). Faturas que sobraram de assinatura encerrada
    // deixam de ser cobradas sozinhas (_shared/assinatura-viva.ts).
    const conferencia = await conferirAntesDeAssinarDeNovo(portaDoStripe(stripe), customerId);
    if (!conferencia.ok) {
      return new Response(
        JSON.stringify({ error: conferencia.mensagem, code: conferencia.codigo }),
        { status: conferencia.status, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Nome, e-mail e endereço da nota no cliente do Stripe; o CPF/CNPJ só no
    // metadata. Toda vez: o Gerente pode ter corrigido os dados desde a última.
    await stripe.customers.update(
      customerId,
      stripeCustomerUpdate(dadosFiscais as BillingDetailsRow, tenantId) as Stripe.CustomerUpdateParams,
    );

    // Teste grátis: só com a oferta ligada (o mesmo secret do cadastro pelo
    // site) e só para documento que nunca teve teste. Sem resposta do banco,
    // sem teste: nunca se promete o que não se cumpre.
    const ofertaLigada = Deno.env.get('PUBLIC_SIGNUP_ENABLED') === 'true';
    let documentoJaTeveTeste = true;
    if (ofertaLigada) {
      const { data: jaTeve, error: docError } = await admin.rpc('documento_teve_teste', { p_tenant_id: tenantId });
      if (docError) console.error('documento_teve_teste falhou; checkout sem teste:', docError.code);
      else documentoJaTeveTeste = jaTeve === true;
    }
    const diasDeTeste = trialDaysForCheckout({
      subscription_id: (tenant.subscription_id as string | null) ?? null,
      ofertaLigada,
      documentoJaTeveTeste,
    });

    const lineItems: Array<{ price: string; quantity: number }> = [
      { price: gerentePrice, quantity: 1 },
    ];
    if (extraSlots > 0 && slotPrice) {
      lineItems.push({ price: slotPrice, quantity: extraSlots });
    }
    const extraAttendants = atendentes.kind === "add" ? atendentes.quantity : 0;
    if (atendentes.kind === "add") {
      lineItems.push({ price: atendentes.price, quantity: atendentes.quantity });
    }

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: lineItems,
      // Rewardful usa client_reference_id para atribuir a indicação (só se houver).
      // O nosso tenant_id vai no metadata (lido pelo stripe-webhook).
      ...(referral ? { client_reference_id: referral } : {}),
      // O cliente da Conta, sempre o mesmo. `customer_email` não vai junto: o
      // e-mail já está no cliente.
      customer: customerId,
      // Cartão SEMPRE, inclusive com teste grátis (é o padrão; explícito para
      // ninguém trocar por 'if_required' sem ler isto): sem cartão, o fim do
      // teste não tem o que cobrar.
      payment_method_collection: "always",
      // Boleto nunca por aqui: tem caminho próprio (cobranca-boleto), sem teste
      // grátis e com a validade e o bloqueio nossos. As formas de pagamento desta
      // tela vêm do painel do Stripe; com a chave "Boleto" ligada lá, ele
      // apareceria ao lado do cartão (medido em 2026-12-15).
      ...({ excluded_payment_method_types: ["boleto"] } as Record<string, unknown>),
      allow_promotion_codes: true,
      subscription_data: {
        metadata: { tenant_id: tenantId, extra_slots: String(extraSlots), extra_attendants: String(extraAttendants) },
        ...(diasDeTeste
          ? {
            trial_period_days: diasDeTeste,
            // Rede de segurança: se ainda assim faltar cartão no fim do teste,
            // a assinatura é cancelada (e a Conta tranca) em vez de seguir.
            trial_settings: { end_behavior: { missing_payment_method: "cancel" } },
          }
          : {}),
      },
      metadata: { tenant_id: tenantId, extra_slots: String(extraSlots), extra_attendants: String(extraAttendants) },
      success_url: successUrl,
      cancel_url: cancelUrl,
    });

    return new Response(JSON.stringify({ url: session.url }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("create-checkout-session error:", err?.message ?? err);
    return new Response(
      JSON.stringify({ error: err?.message ?? "Erro ao iniciar checkout" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
