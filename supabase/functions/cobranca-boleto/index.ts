// =============================================================================
// cobranca-boleto — assinar por boleto, ver o boleto, gerar um novo (sessão 2)
// =============================================================================
// POST com a sessão do Gerente, corpo { acao, ... }:
//   assinar     { extraSlots?, cupom? }  assinatura nova por boleto, sem teste
//               grátis, com os dados para a nota fiscal da Conta. Devolve o
//               boleto (ou "paga_sem_boleto" com cupom de 100%).
//   boleto      o boleto em aberto da Conta, para a tela mostrar.
//   gerar_novo  valendo: o mesmo; vencido: outro na mesma fatura (5 dias).
//   estado      o que as telas mostram (sessão 3): se a Conta pode assinar por
//               boleto, o boleto em aberto, o último, atraso e bloqueio.
//
// Ligado para todos em 2026-12-17 (BOLETO_LIGADO=true). Sem o secret, só
// as Contas de BOLETO_CONTAS_TESTE ASSINAM por boleto (503 para as outras).
// "estado" responde a todas, com liberado = false: é assim que o site sabe
// esconder a opção. "boleto" e "gerar_novo" passam também para a Conta que já
// tem boleto, para que desligar o interruptor nunca deixe alguém sem ter como
// pagar. A Revenda não usa boleto (só cartão).
//
// É caminho do pagamento: funciona com a Conta bloqueada (lista LIVRES de
// src/lib/access/travaNoServidor.test.ts). As regras moram em _shared/boleto.ts.
// =============================================================================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.121.0";
import Stripe from "npm:stripe@14.14.0";
import { can, CAPABILITY_DENIAL_MESSAGES, statusDenialMessage } from "../_shared/capabilities.ts";
import { checkoutBlockReason } from "../_shared/subscription-state.ts";
import { conferirAntesDeAssinarDeNovo, portaDoStripe } from "../_shared/assinatura-viva.ts";
import { decideCheckoutAttendants, grantedAttendants, ATTENDANT_PRODUCT_ENV, type PriceLike } from "../_shared/attendant-billing.ts";
import {
  BILLING_DETAILS_MISSING_MESSAGE,
  billingDetailsMissing,
  stripeCustomerUpdate,
  type BillingDetailsRow,
} from "../_shared/billing-details.ts";
import { clienteDaConta, naoExiste } from "../_shared/stripe-cliente.ts";
import { apiLiberada } from "../_shared/api/nucleo.ts";
import {
  BOLETO_CONTAS_TESTE_ENV,
  BOLETO_LIGADO_ENV,
  BoletoError,
  MSG_CUPOM_INVALIDO,
  MSG_CONTA_DE_REVENDA,
  MSG_DESLIGADO,
  MSG_SEM_BOLETO,
  assinarPorBoleto,
  boletoDaAssinaturaAtual,
  boletoParaTela,
  estadoParaTela,
  gerarNovoBoleto,
  recusaDoBoleto,
  recusaDoCupom,
  type BoletoDaConta,
  type BoletoGravado,
  type LinhaDoBoleto,
} from "../_shared/boleto.ts";
import type { LinhaDaRecusa } from "../_shared/boleto-recusa.ts";
import { corsDaOrigem } from "../_shared/validation.ts";

// CORS pela origem de quem chama (S20, checkup 2026-12): o site fica no www, e
// outro site não lê a resposta. Era "*".

const COLUNAS_DA_NOTA =
  "person_type, tax_id, legal_name, cep, street, number, complement, district, city, city_ibge_code, state, invoice_email, cpf_cidade_confirmada_em";

Deno.serve(async (req) => {
  const corsHeaders = await corsDaOrigem(req.headers.get("origin"));
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");
  const planoPrice = Deno.env.get("STRIPE_PRICE_GERENTE") ?? Deno.env.get("STRIPE_PRICE_ID");
  const slotPrice = Deno.env.get("STRIPE_PRICE_STORE_SLOT");
  if (!url || !service || !stripeSecret || !planoPrice) return json({ error: "Cobrança ainda não configurada." }, 500);

  const admin = createClient(url, service, { auth: { persistSession: false } });

  try {
    // ---- Quem chama ----
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Não autenticado" }, 401);
    const { data: { user }, error: erroLogin } = await admin.auth.getUser(token);
    if (erroLogin || !user) return json({ error: "Não autenticado" }, 401);

    const { data: perfil } = await admin
      .from("profiles")
      .select("tenant_id, role, status, capabilities")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!perfil?.tenant_id) return json({ error: "Conta não encontrada para este usuário." }, 400);
    if (perfil.status !== "active") return json({ error: statusDenialMessage(perfil.status as string) }, 403);
    if (!can(perfil.role as string, "billing.manage", perfil.capabilities as Record<string, unknown> | null)) {
      return json({ error: CAPABILITY_DENIAL_MESSAGES["billing.manage"] }, 403);
    }
    const contaId = perfil.tenant_id as string;

    const { data: conta } = await admin
      .from("tenants")
      .select("name, kind, subscription_id, subscription_status, stripe_customer_id, atendente_extra_price_id, revenda_id")
      .eq("id", contaId)
      .maybeSingle();
    if (conta?.kind !== "account") {
      return json({ error: "O plano é contratado pela Conta, não pela Loja. Fale com o Gerente responsável pela sua Conta." }, 403);
    }

    // ---- Liberação (sessão 4). Conta de Revenda: nunca, quem paga é a Revenda. ----
    const liberado = !conta.revenda_id &&
      apiLiberada(Deno.env.get(BOLETO_LIGADO_ENV), Deno.env.get(BOLETO_CONTAS_TESTE_ENV), contaId);

    const corpo = (await req.json().catch(() => null)) as { acao?: unknown; extraSlots?: unknown; cupom?: unknown } | null;
    const acao = corpo?.acao;

    // As linhas da Conta (poucas: uma por fatura).
    const { data: linhas, error: erroLinhas } = await admin
      .from("boletos")
      .select("stripe_invoice_id, tenant_id, stripe_subscription_id, primeira, situacao, valor_centavos, vence_em, em_atraso_desde, bloqueia_em, stripe_payment_intent_id, boleto_numero, boleto_url, boleto_pdf, boleto_vence_em, geracoes, fatura_url, pago_em, created_at")
      .eq("tenant_id", contaId)
      .order("created_at", { ascending: false })
      .limit(24);
    if (erroLinhas) throw new Error(`boletos: ${erroLinhas.code}`);
    const daConta = (linhas ?? []) as BoletoDaConta[];
    const atual = (conta.subscription_id as string | null) ?? null;
    const status = (conta.subscription_status as string | null) ?? null;

    // ---- estado: o que as telas mostram (responde com o interruptor desligado) ----
    if (acao === "estado") {
      return json({ ok: true, ...estadoParaTela(daConta, atual, liberado, new Date(), status) });
    }

    if (conta.revenda_id) return json({ error: MSG_CONTA_DE_REVENDA, code: "conta_de_revenda" }, 409);

    // Ver e trocar o boleto: liberada, ou já com boleto. Assinar: só liberada.
    if (!liberado && (acao === "assinar" || daConta.length === 0)) {
      return json({ error: MSG_DESLIGADO, code: "boleto_desligado" }, 503);
    }

    const stripe = new Stripe(stripeSecret, {
      apiVersion: "2024-12-18.acacia" as Stripe.LatestApiVersion,
      httpClient: Stripe.createFetchHttpClient(),
    });

    const gravar = async (linha: LinhaDoBoleto): Promise<BoletoGravado> => {
      const { data, error } = await admin.rpc("boleto_gravar", linha);
      if (error) throw new Error(`boleto_gravar: ${error.code ?? error.message}`);
      return data as BoletoGravado;
    };
    const dadosDaNota = async (id: string): Promise<BillingDetailsRow | null> => {
      const { data, error } = await admin.from("tenant_billing_details").select(COLUNAS_DA_NOTA).eq("tenant_id", id).maybeSingle();
      if (error) throw new Error(`dados da nota: ${error.code}`);
      return (data as BillingDetailsRow | null) ?? null;
    };
    const boletoEmAberto = async (id: string): Promise<BoletoGravado | null> => {
      const { data, error } = await admin
        .from("boletos")
        .select("*")
        .eq("tenant_id", id)
        .eq("situacao", "aberto")
        .order("primeira", { ascending: true })
        .order("vence_em", { ascending: true })
        .limit(24);
      if (error) throw new Error(`boletos: ${error.code}`);
      // Renovação de assinatura já encerrada não é o boleto desta Conta hoje.
      return ((data ?? []) as BoletoGravado[]).find((b) => boletoDaAssinaturaAtual(b, atual, status)) ?? null;
    };
    // O motivo de cada recusa do Stripe, para o superadmin (e o sino dele).
    const registrarRecusa = async (linha: LinhaDaRecusa) => {
      const { error } = await admin.rpc("boleto_recusa_registrar", linha);
      if (error) throw error;
    };
    const recusasDaFatura = async (invoiceId: string): Promise<number> => {
      const { count, error } = await admin.from("boleto_recusas").select("id", { count: "exact", head: true }).eq("stripe_invoice_id", invoiceId);
      if (error) throw new Error(`boleto_recusas: ${error.code}`);
      return count ?? 0;
    };
    const agora = new Date();

    // ---- boleto: o que está em aberto ----
    if (acao === "boleto") {
      const b = await boletoEmAberto(contaId);
      return json({ ok: true, boleto: b ? boletoParaTela(b, agora) : null });
    }

    // ---- gerar_novo ----
    if (acao === "gerar_novo") {
      const r = await gerarNovoBoleto(
        { stripe, boletoEmAberto, dadosDaNota, gravar, recusasDaFatura, registrarRecusa, agora: () => new Date() },
        contaId,
      );
      console.log(`cobranca-boleto: gerar_novo Conta ${contaId} -> ${r.situacao} (fatura ${r.boleto.stripe_invoice_id})`);
      return json({ ok: true, situacao: r.situacao, boleto: boletoParaTela(r.boleto, new Date()) });
    }

    if (acao !== "assinar") return json({ error: "Ação desconhecida." }, 400);

    // ---- assinar ----
    const bloqueio = checkoutBlockReason(status);
    if (bloqueio) return json({ error: bloqueio }, 409);

    // Primeiro boleto ainda em aberto: devolve o mesmo (clique duplo, outra aba).
    const aberto = daConta.find((b) => b.primeira && b.situacao === "aberto");
    if (aberto) return json({ ok: true, situacao: "boleto", boleto: boletoParaTela(aberto, agora) });

    const extraSlots = Math.max(0, Math.min(100, Math.floor(Number(corpo?.extraSlots) || 0)));
    if (extraSlots > 0 && !slotPrice) return json({ error: "Compra de lojas extras ainda não configurada." }, 500);

    const nota = await dadosDaNota(contaId);
    if (billingDetailsMissing(nota).length > 0) {
      return json({ error: BILLING_DETAILS_MISSING_MESSAGE, code: "billing_details_missing" }, 422);
    }

    // Atendentes extras que a Conta já tem: mesma regra do checkout do cartão.
    const attendantProduct = Deno.env.get(ATTENDANT_PRODUCT_ENV)?.trim() || null;
    const concedidos = await grantedAttendants(admin, contaId);
    const attendantPriceId = (conta.atendente_extra_price_id as string | null) ?? null;
    let attendantPrice: PriceLike | null = null;
    if (concedidos > 0 && attendantProduct && attendantPriceId) {
      try {
        attendantPrice = await stripe.prices.retrieve(attendantPriceId);
      } catch (err) {
        if (!naoExiste(err)) throw err;
      }
    }
    const atendentes = decideCheckoutAttendants({ concedidos, productId: attendantProduct, priceId: attendantPriceId, price: attendantPrice, tenantId: contaId });
    if (atendentes.kind === "blocked") return json({ error: atendentes.error }, atendentes.status);

    // Cupom: o código que a pessoa digitou, conferido no Stripe.
    let codigoPromocional: string | null = null;
    const cupom = typeof corpo?.cupom === "string" ? corpo.cupom.trim() : "";
    if (cupom) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(cupom)) return json({ error: MSG_CUPOM_INVALIDO, code: "cupom_invalido" }, 422);
      const achados = await stripe.promotionCodes.list({ code: cupom, active: true, limit: 1 });
      codigoPromocional = achados.data[0]?.id ?? null;
      if (!codigoPromocional) return json({ error: MSG_CUPOM_INVALIDO, code: "cupom_invalido" }, 422);
    }

    const clienteId = await clienteDaConta(stripe, admin, {
      tenantId: contaId,
      nome: (conta.name as string | null) ?? null,
      email: user.email ?? null,
      atual: (conta.stripe_customer_id as string | null) ?? null,
    });

    // A mesma conferência do cartão: nunca uma segunda assinatura com a
    // primeira viva no Stripe (_shared/assinatura-viva.ts).
    const conferencia = await conferirAntesDeAssinarDeNovo(portaDoStripe(stripe), clienteId);
    if (!conferencia.ok) return json({ error: conferencia.mensagem, code: conferencia.codigo }, conferencia.status);

    try {
      await stripe.customers.update(clienteId, stripeCustomerUpdate(nota as BillingDetailsRow, contaId) as Stripe.CustomerUpdateParams);
    } catch (err) {
      // Os mesmos dados do pagador (o email, por exemplo) já podem ser recusados aqui.
      throw await recusaDoBoleto(registrarRecusa, err, { contaId, momento: "assinar", faturaId: null, pagador: nota });
    }

    const itens: Array<{ price: string; quantity: number }> = [{ price: planoPrice, quantity: 1 }];
    if (extraSlots > 0 && slotPrice) itens.push({ price: slotPrice, quantity: extraSlots });
    const extraAttendants = atendentes.kind === "add" ? atendentes.quantity : 0;
    if (atendentes.kind === "add") itens.push({ price: atendentes.price, quantity: atendentes.quantity });

    // A chave amarra a tentativa à Conta e a quantos boletos e recusas ela já
    // teve: clique duplo cria UMA assinatura; a tentativa seguinte (depois de
    // vencer, ou de ser recusada e corrigir os dados) é outra.
    const { count: gerados, error: erroGerados } = await admin
      .from("boletos")
      .select("stripe_invoice_id", { count: "exact", head: true })
      .eq("tenant_id", contaId)
      .eq("primeira", true);
    const { count: recusados, error: erroRecusados } = await admin
      .from("boleto_recusas")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", contaId)
      .eq("momento", "assinar");
    if (erroGerados || erroRecusados) throw new Error(`tentativas: ${(erroGerados ?? erroRecusados)?.code}`);
    const tentativas = (gerados ?? 0) + (recusados ?? 0);
    const chave = `convoflow-boleto-assinar:${contaId}:${tentativas}:${extraSlots}:${extraAttendants}:${codigoPromocional ?? "sem-cupom"}`;

    const r = await assinarPorBoleto(
      { stripe, gravar, registrarRecusa },
      {
        contaId,
        clienteId,
        itens,
        codigoPromocional,
        pagador: nota as BillingDetailsRow,
        metadata: { extra_slots: String(extraSlots), extra_attendants: String(extraAttendants) },
        chave,
      },
    );
    console.log(`cobranca-boleto: assinar Conta ${contaId} -> ${r.situacao} (${r.assinatura})`);
    if (r.situacao === "paga_sem_boleto") return json({ ok: true, situacao: r.situacao });
    return json({ ok: true, situacao: r.situacao, boleto: boletoParaTela(r.boleto, new Date()) });
  } catch (err) {
    if (err instanceof BoletoError) return json({ error: err.message, code: err.code }, err.status);
    if (recusaDoCupom(err)) {
      return json({ error: MSG_CUPOM_INVALIDO, code: "cupom_invalido" }, 422);
    }
    // Erro do Stripe pode repetir dado do pagador: no log, só o tipo e o código.
    const e = err as { type?: unknown; code?: unknown; message?: unknown } | null;
    console.error("cobranca-boleto: falhou", e?.type ? `${e.type} ${e.code ?? ""}` : String(e?.message ?? err));
    return json({ error: err instanceof Error && err.message === MSG_SEM_BOLETO ? MSG_SEM_BOLETO : "Não foi possível concluir agora. Tente de novo em alguns minutos." }, 500);
  }
});
