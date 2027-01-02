// =============================================================================
// boleto — a cobrança da assinatura por boleto (sessão 2 de 4)
// =============================================================================
// Montagem medida no Stripe de teste (docs/BOLETO_ENSAIO.md, "Montagem
// recomendada"):
//
//   1. Assinar: assinatura com cobrança automática, `default_incomplete`, só
//      boleto, sem teste grátis, marcada com metadata.forma = 'boleto'. Nós
//      confirmamos o pagamento da primeira fatura com os dados da nota e validade
//      de 5 dias. A assinatura fica `incomplete` (não libera a Conta) até o
//      boleto ser pago; se ele vence, o Stripe anula a fatura e encerra a
//      assinatura (`incomplete_expired`) e a Conta pode assinar de novo.
//   2. Primeira fatura paga: a assinatura passa para fatura enviada com 5 dias
//      para pagar. Cada renovação gera o boleto aqui, quando a fatura é
//      finalizada, com validade até o dia do vencimento da fatura.
//   3. Bloqueio: nosso, pela data (public.boletos.bloqueia_em, migração
//      20261211000001). O Stripe deixa `past_due` por semanas.
//   4. "Gerar novo boleto": com o boleto valendo, devolve o mesmo; vencido,
//      gera outro na mesma fatura. O primeiro boleto não tem segundo.
//   5. Recusa do Stripe: o motivo é guardado na hora (boleto-recusa.ts e
//      public.boleto_recusas), o superadmin é avisado e o cliente lê o campo a
//      conferir ou que o problema não é dele. A tentativa seguinte usa outra
//      chave de idempotência: com a mesma, o Stripe recusaria o dado corrigido
//      (medido em 2026-12-16).
//
// Tudo o que vem do Stripe é RELIDO (a fatura e o pagamento de agora), como no
// resto do webhook: evento repetido ou fora de ordem grava a mesma coisa, e a
// situação no banco só anda para a frente.
//
// Sem Deno aqui: o Vitest testa (src/lib/billing/boleto.test.ts) e o ensaio no
// Stripe de teste usa este mesmo arquivo (scripts/boleto-teste/ensaio.ts).
// =============================================================================

import type { BillingDetailsRow } from './billing-details.ts';
import { classificarRecusa, linhaDaRecusa, respostaDaRecusa, type ClasseDaRecusa, type LinhaDaRecusa, type MomentoDaRecusa } from './boleto-recusa.ts';

/** A marca na assinatura: metadata.forma. */
export const FORMA_BOLETO = 'boleto';
/** Validade do boleto da assinatura nova e do boleto gerado de novo. */
export const VALIDADE_DO_BOLETO_DIAS = 5;
/** Fatura enviada: dias entre a emissão e o vencimento. */
export const DIAS_PARA_PAGAR = 5;

/** Liberação: secret "true" libera todas; desligada, só as Contas da lista. */
export const BOLETO_LIGADO_ENV = 'BOLETO_LIGADO';
export const BOLETO_CONTAS_TESTE_ENV = 'BOLETO_CONTAS_TESTE';

export const MSG_DESLIGADO = 'O pagamento por boleto ainda não está disponível.';

/** Conta de cliente de Revenda não tem assinatura própria: nem cartão (create-checkout-session), nem boleto. */
export const MSG_CONTA_DE_REVENDA =
  'Esta Conta não tem assinatura própria: o acesso é da empresa que contratou o sistema para você. Fale com o suporte dela.';
export const MSG_EM_ATRASO =
  'Há um boleto vencido nesta Conta. Pague o boleto para voltar a mudar Lojas adicionais, atendentes extras, API e Agentes de IA.';
export const MSG_PRIMEIRO_EM_ABERTO =
  'Esta Conta já tem um boleto da assinatura em aberto. Pague esse boleto ou espere ele vencer antes de assinar de outro jeito.';
export const MSG_SEM_BOLETO = 'Esta Conta não tem boleto em aberto.';
export const MSG_PRIMEIRO_VENCIDO =
  'O boleto da assinatura venceu sem pagamento e a assinatura foi encerrada. Assine de novo para gerar outro boleto.';
export const MSG_PRIMEIRO_VENCIDO_AGUARDE =
  'O boleto da assinatura venceu sem pagamento. O Stripe encerra essa tentativa em até 1 dia útil; depois disso, assine de novo para gerar outro boleto.';
export const MSG_CUPOM_INVALIDO = 'Esse cupom não vale. Confira o código ou assine sem cupom.';
export const MSG_FATURA_PAGA = 'Este boleto já foi pago.';

export class BoletoError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = 'boleto') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const MSG_ATRASO_INDISPONIVEL =
  'Não foi possível conferir os boletos da Conta agora. Tente de novo em alguns minutos.';

/** O mínimo do cliente do Supabase para perguntar ao banco. */
export interface ClienteComRpc {
  // deno-lint-ignore no-explicit-any
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: any; error: { message?: string; code?: string } | null }>;
}

/**
 * Há boleto de renovação vencido e sem pagamento? (public.boleto_em_atraso.)
 * Enquanto houver, Loja extra, Atendente extra, API e Agentes de IA não mudam:
 * o valor novo entraria num boleto que já está atrasado. Sem resposta do banco
 * a mudança também não sai (LANÇA): "não sei" não mexe em cobrança.
 */
export async function contaComBoletoEmAtraso(admin: ClienteComRpc, contaId: string): Promise<boolean> {
  const { data, error } = await admin.rpc('boleto_em_atraso', { p_conta: contaId });
  if (error) throw new BoletoError(MSG_ATRASO_INDISPONIVEL, 503, 'boleto_indisponivel');
  return data === true;
}

// -----------------------------------------------------------------------------
// Datas (Brasília)
// -----------------------------------------------------------------------------

/** O dia de Brasília, "aaaa-mm-dd". */
export function diaDeBrasilia(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);
}

/**
 * Validade do boleto de uma renovação: até o dia (Brasília) em que a fatura
 * vence, contado de hoje. Nunca menos de 1 dia (fatura finalizada atrasada).
 * O boleto vence às 23h59 de Brasília do último dia (medido no ensaio).
 */
export function diasAteOVencimento(vencimentoUnix: number, agora: Date): number {
  const dias = diasEntre(diaDeBrasilia(agora), diaDeBrasilia(new Date(vencimentoUnix * 1000)));
  return Math.max(1, Math.min(60, dias));
}

/**
 * As mesmas datas das colunas calculadas de public.boletos (a fonte é o SQL;
 * esta cópia serve para texto de email e para os testes, que conferem as duas).
 */
export function datasDoVencimento(venceEm: Date): { emAtrasoDesde: Date; bloqueiaEm: Date } {
  const dia = diaDeBrasilia(venceEm);
  const meiaNoite = (mais: number) => {
    const d = new Date(`${dia}T00:00:00-03:00`);
    d.setUTCDate(d.getUTCDate() + mais);
    return d;
  };
  return { emAtrasoDesde: meiaNoite(1), bloqueiaEm: meiaNoite(4) };
}

// -----------------------------------------------------------------------------
// Formas mínimas do Stripe (API 2024-12-18.acacia)
// -----------------------------------------------------------------------------

// deno-lint-ignore no-explicit-any
export type StripeLike = any;

type Obj = Record<string, unknown>;

function idDe(v: unknown): string | null {
  if (typeof v === 'string' && v) return v;
  if (v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string') return (v as { id: string }).id || null;
  return null;
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function unixParaIso(v: unknown): string | null {
  const n = num(v);
  return n && n > 0 ? new Date(n * 1000).toISOString() : null;
}

/** A assinatura é das de boleto? */
export function assinaturaPorBoleto(sub: unknown): boolean {
  const meta = ((sub as { metadata?: Obj | null } | null)?.metadata ?? {}) as Obj;
  return meta.forma === FORMA_BOLETO;
}

/** A assinatura da fatura (acacia: invoice.subscription; basil: parent). */
export function assinaturaDaFatura(invoice: Obj): string | null {
  const parent = (invoice.parent ?? {}) as { subscription_details?: { subscription?: unknown } };
  return idDe(invoice.subscription) ?? idDe(parent.subscription_details?.subscription);
}

export interface BoletoDoPagamento {
  numero: string | null;
  url: string | null;
  pdf: string | null;
  venceEm: string | null;
}

/** O boleto que o pagamento mostra agora (next_action), ou null. */
export function boletoDoPagamento(pi: unknown): BoletoDoPagamento | null {
  const p = (pi ?? {}) as Obj;
  const acao = (p.next_action ?? {}) as Obj;
  const b = (acao.boleto_display_details ?? null) as Obj | null;
  if (!b) return null;
  return {
    numero: typeof b.number === 'string' ? b.number : null,
    url: typeof b.hosted_voucher_url === 'string' ? b.hosted_voucher_url : null,
    pdf: typeof b.pdf === 'string' ? b.pdf : null,
    venceEm: unixParaIso(b.expires_at),
  };
}

/** Os dados do pagador do boleto, a partir dos dados para a nota fiscal. */
export function dadosDoPagador(row: BillingDetailsRow): Record<string, unknown> {
  const linha1 = [row.street?.trim(), row.number?.trim()].filter(Boolean).join(', ');
  const linha2 = [row.complement?.trim(), row.district?.trim()].filter(Boolean).join(', ');
  return {
    type: 'boleto',
    boleto: { tax_id: row.tax_id ?? '' },
    billing_details: {
      name: row.legal_name?.trim() || undefined,
      email: row.invoice_email?.trim() || undefined,
      address: {
        line1: linha1 || undefined,
        line2: linha2 || undefined,
        city: row.city?.trim() || undefined,
        state: row.state?.trim() || undefined,
        postal_code: row.cep ?? undefined,
        country: 'BR',
      },
    },
  };
}

// -----------------------------------------------------------------------------
// A linha de public.boletos
// -----------------------------------------------------------------------------

/** Os argumentos de public.boleto_gravar. */
export interface LinhaDoBoleto {
  p_invoice: string;
  p_conta: string;
  p_assinatura: string;
  p_primeira: boolean;
  p_situacao: 'aberto' | 'pago' | 'anulado';
  p_valor_centavos: number;
  p_vence_em: string;
  p_payment_intent: string | null;
  p_boleto_numero: string | null;
  p_boleto_url: string | null;
  p_boleto_pdf: string | null;
  p_boleto_vence_em: string | null;
  p_fatura_url: string | null;
}

/** A linha como o banco devolve (o que este código lê). */
export interface BoletoGravado {
  stripe_invoice_id: string;
  tenant_id: string;
  stripe_subscription_id: string;
  primeira: boolean;
  situacao: 'aberto' | 'pago' | 'anulado';
  valor_centavos: number;
  vence_em: string;
  em_atraso_desde: string;
  bloqueia_em: string;
  stripe_payment_intent_id: string | null;
  boleto_numero: string | null;
  boleto_url: string | null;
  boleto_pdf: string | null;
  boleto_vence_em: string | null;
  geracoes: number;
  fatura_url: string | null;
}

/** A primeira fatura da assinatura (a do boleto que libera a Conta). */
export function primeiraFatura(invoice: Obj): boolean {
  return invoice.billing_reason === 'subscription_create';
}

/**
 * O estado da fatura relida, para boleto_gravar. Null = nada a gravar ainda
 * (rascunho, ou primeira fatura sem boleto: sem data não há o que vigiar).
 *
 * `venceConhecido`: o vencimento já gravado da fatura. A primeira fatura não
 * tem due_date, e depois de paga ou anulada o Stripe não mostra mais o boleto:
 * sem isto, o "pago" do primeiro boleto não teria data e não seria gravado.
 */
export function linhaDaFatura(invoice: Obj, contaId: string, venceConhecido: string | null = null): LinhaDoBoleto | null {
  const id = idDe(invoice.id);
  const assinatura = assinaturaDaFatura(invoice);
  if (!id || !assinatura) return null;
  const status = invoice.status;
  // Incobrável continua sendo dívida (o Stripe ainda aceita o pagamento): só pagar
  // ou anular tira o boleto de aberto. Senão uma regra do painel do Stripe que
  // marca fatura velha como incobrável destrancaria a Conta sem pagamento.
  const situacao = status === 'paid' ? 'pago' : status === 'void' ? 'anulado' : status === 'open' || status === 'uncollectible' ? 'aberto' : null;
  if (!situacao) return null;

  const pi = invoice.payment_intent as Obj | string | null | undefined;
  const boleto = pi && typeof pi === 'object' ? boletoDoPagamento(pi) : null;
  const primeira = primeiraFatura(invoice);
  // Renovação: o vencimento da fatura. Primeira: a validade do boleto.
  const venceEm = unixParaIso(invoice.due_date) ?? venceConhecido ?? boleto?.venceEm ?? null;
  if (!venceEm) return null;

  return {
    p_invoice: id,
    p_conta: contaId,
    p_assinatura: assinatura,
    p_primeira: primeira,
    p_situacao: situacao,
    p_valor_centavos: Math.max(0, Math.round(num(invoice.amount_due) ?? 0)),
    p_vence_em: venceEm,
    p_payment_intent: idDe(pi),
    p_boleto_numero: boleto?.numero ?? null,
    p_boleto_url: boleto?.url ?? null,
    p_boleto_pdf: boleto?.pdf ?? null,
    p_boleto_vence_em: boleto?.venceEm ?? null,
    p_fatura_url: typeof invoice.hosted_invoice_url === 'string' ? invoice.hosted_invoice_url : null,
  };
}

/**
 * A renovação precisa que geremos o boleto agora? Só fatura enviada, aberta,
 * com valor, cujo pagamento nunca teve boleto (sem erro de boleto vencido): o
 * boleto vencido só é trocado quando o Gerente pede ("Gerar novo boleto").
 */
export function precisaGerarBoleto(invoice: Obj, jaGerados: number): boolean {
  if (invoice.status !== 'open') return false;
  if (invoice.collection_method !== 'send_invoice') return false;
  if ((num(invoice.amount_due) ?? 0) <= 0) return false;
  if (jaGerados > 0) return false;
  const pi = invoice.payment_intent as Obj | null | undefined;
  if (!pi || typeof pi !== 'object') return false;
  return pi.status === 'requires_payment_method' && !pi.last_payment_error;
}

/** O boleto da linha ainda vale agora? */
export function boletoValendo(linha: Pick<BoletoGravado, 'boleto_vence_em'>, agora: Date): boolean {
  return !!linha.boleto_vence_em && Date.parse(linha.boleto_vence_em) > agora.getTime();
}

// -----------------------------------------------------------------------------
// Stripe
// -----------------------------------------------------------------------------

export async function lerFatura(stripe: StripeLike, invoiceId: string): Promise<Obj> {
  return await stripe.invoices.retrieve(invoiceId, { expand: ['payment_intent'] });
}

/** Gera o boleto confirmando o pagamento da fatura. */
export async function gerarBoletoNoPagamento(
  stripe: StripeLike,
  paymentIntentId: string,
  pagador: BillingDetailsRow,
  dias: number,
  idempotencyKey: string,
): Promise<void> {
  await stripe.paymentIntents.confirm(
    paymentIntentId,
    {
      payment_method_data: dadosDoPagador(pagador),
      payment_method_options: { boleto: { expires_after_days: dias } },
    },
    { idempotencyKey },
  );
}

/** "O pagamento já tem um boleto": o Stripe recusa mexer, e não é erro nosso. */
function pagamentoJaComBoleto(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === 'payment_intent_unexpected_state';
}

/** Guarda o motivo de uma recusa (public.boleto_recusa_registrar). */
export type RegistrarRecusa = (linha: LinhaDaRecusa) => Promise<unknown>;

/**
 * O Stripe recusou: guarda o motivo e devolve o erro com a frase certa para o
 * cliente. Guardar nunca troca o erro por outro: se o banco falhar, fica só no
 * log (sem a mensagem do Stripe, que pode repetir dado do pagador).
 */
export async function recusaDoBoleto(
  registrar: RegistrarRecusa,
  err: unknown,
  onde: { contaId: string; momento: MomentoDaRecusa; faturaId: string | null; pagador: BillingDetailsRow | null },
): Promise<BoletoError> {
  const linha = linhaDaRecusa(err, onde);
  console.warn(`boleto recusado (${onde.momento}): ${linha.p_classe} ${linha.p_tipo ?? ''} ${linha.p_codigo ?? ''} ${linha.p_campo ?? ''} pedido ${linha.p_pedido ?? 'sem número'}`);
  try {
    await registrar(linha);
  } catch (e) {
    console.error('boleto recusado: o motivo não foi gravado', (e as { code?: unknown; message?: unknown } | null)?.code ?? (e as Error)?.message);
  }
  const r = respostaDaRecusa(classificarRecusa(err), onde.momento);
  return new BoletoError(r.mensagem, r.status, r.code);
}

/** A chave de idempotência de um boleto da fatura: outra a cada recusa já guardada. */
export function chaveDoBoleto(faturaId: string, geracao: number, recusas: number): string {
  return `convoflow-boleto:${faturaId}:${geracao}${recusas > 0 ? `:${recusas}` : ''}`;
}

/**
 * Depois da primeira fatura paga: fatura enviada, 5 dias para pagar. Só uma
 * vez (a assinatura relida diz se já passou).
 */
export async function passarParaFaturaEnviada(stripe: StripeLike, sub: Obj): Promise<boolean> {
  if (!assinaturaPorBoleto(sub)) return false;
  if (sub.status !== 'active' || sub.collection_method !== 'charge_automatically') return false;
  await stripe.subscriptions.update(
    sub.id,
    { collection_method: 'send_invoice', days_until_due: DIAS_PARA_PAGAR },
    { idempotencyKey: `convoflow-boleto-fatura-enviada:${sub.id}` },
  );
  return true;
}

// -----------------------------------------------------------------------------
// O webhook
// -----------------------------------------------------------------------------

export interface BoletoWebhookDeps {
  stripe: StripeLike;
  /** A Conta (kind='account') da assinatura: pelo vínculo ou pelo metadata. */
  contaDaAssinatura(subscriptionId: string, metadataTenant: string | null): Promise<string | null>;
  /** Os dados para a nota fiscal da Conta (pagador do boleto). */
  dadosDaNota(contaId: string): Promise<BillingDetailsRow | null>;
  /** O que já está gravado da fatura (null = nenhuma linha). */
  boletoDaFatura(invoiceId: string): Promise<{ geracoes: number; vence_em: string } | null>;
  /** public.boleto_gravar. Deve LANÇAR se o banco recusar. */
  gravar(linha: LinhaDoBoleto): Promise<BoletoGravado>;
  /** Quantas recusas do Stripe esta fatura já teve. */
  recusasDaFatura(invoiceId: string): Promise<number>;
  registrarRecusa: RegistrarRecusa;
  agora(): Date;
}

export type BoletoWebhookResultado =
  | { resultado: 'nao_e_boleto' }
  | { resultado: 'sem_conta'; assinatura: string }
  | {
    resultado: 'feito';
    conta: string;
    assinatura: string;
    faturaEnviada: boolean;
    gerado: boolean;
    /** O Stripe recusou por causa de um dado do pagador (já guardado e avisado). */
    recusado: ClasseDaRecusa | null;
    linha: BoletoGravado | null;
  };

/** De qual fatura e de qual assinatura o evento fala. */
export function ponteiroDoBoleto(event: { type?: unknown; data?: { object?: unknown } | null }): {
  invoiceId: string | null;
  subscriptionId: string | null;
} {
  const type = typeof event?.type === 'string' ? event.type : '';
  const obj = (event?.data?.object ?? {}) as Obj;
  if (type.startsWith('invoice.')) return { invoiceId: idDe(obj.id), subscriptionId: assinaturaDaFatura(obj) };
  if (type.startsWith('customer.subscription.')) return { invoiceId: null, subscriptionId: idDe(obj.id) };
  if (type.startsWith('payment_intent.')) {
    const tipos = Array.isArray(obj.payment_method_types) ? obj.payment_method_types : [];
    if (!tipos.includes('boleto')) return { invoiceId: null, subscriptionId: null };
    return { invoiceId: idDe(obj.invoice), subscriptionId: null };
  }
  return { invoiceId: null, subscriptionId: null };
}

/**
 * Um trabalho a mais do stripe-webhook, independente dos outros três. Só age
 * em assinatura marcada como boleto: o evento de cartão sai na primeira
 * pergunta, sem chamada a mais ao Stripe quando o webhook já releu a
 * assinatura (visto.assinatura).
 */
export async function boletoNoWebhook(
  event: { type?: unknown; data?: { object?: unknown } | null },
  visto: { assinatura?: unknown },
  deps: BoletoWebhookDeps,
): Promise<BoletoWebhookResultado> {
  const ponteiro = ponteiroDoBoleto(event);
  if (!ponteiro.invoiceId && !ponteiro.subscriptionId) return { resultado: 'nao_e_boleto' };

  // A fatura relida (quando o evento fala de uma).
  let fatura: Obj | null = null;
  let subId = ponteiro.subscriptionId;
  if (!subId && ponteiro.invoiceId) {
    fatura = await lerFatura(deps.stripe, ponteiro.invoiceId);
    subId = assinaturaDaFatura(fatura);
  }
  if (!subId) return { resultado: 'nao_e_boleto' };

  const jaLida = visto.assinatura as Obj | undefined;
  const sub: Obj = jaLida && idDe(jaLida.id) === subId ? jaLida : await deps.stripe.subscriptions.retrieve(subId);
  if (!assinaturaPorBoleto(sub)) return { resultado: 'nao_e_boleto' };

  const meta = (sub.metadata ?? {}) as Obj;
  const conta = await deps.contaDaAssinatura(subId, typeof meta.tenant_id === 'string' ? meta.tenant_id : null);
  if (!conta) return { resultado: 'sem_conta', assinatura: subId };

  // Primeira fatura paga (ou cupom de 100%): daqui em diante, fatura enviada.
  const faturaEnviada = await passarParaFaturaEnviada(deps.stripe, sub);

  let linha: BoletoGravado | null = null;
  let gerado = false;
  let recusado: ClasseDaRecusa | null = null;
  if (ponteiro.invoiceId) {
    fatura = fatura ?? (await lerFatura(deps.stripe, ponteiro.invoiceId));
    const gravado = await deps.boletoDaFatura(ponteiro.invoiceId);
    if (precisaGerarBoleto(fatura, gravado?.geracoes ?? 0)) {
      const pagador = await deps.dadosDaNota(conta);
      const pi = fatura.payment_intent as Obj;
      if (pagador) {
        const dias = diasAteOVencimento(num(fatura.due_date) ?? 0, deps.agora());
        const recusas = await deps.recusasDaFatura(ponteiro.invoiceId);
        try {
          await gerarBoletoNoPagamento(deps.stripe, idDe(pi) as string, pagador, dias, chaveDoBoleto(ponteiro.invoiceId, 1, recusas));
          gerado = true;
        } catch (e) {
          // Outra entrega do mesmo evento gerou antes: relê e segue.
          if (!pagamentoJaComBoleto(e)) {
            await recusaDoBoleto(deps.registrarRecusa, e, { contaId: conta, momento: 'renovacao', faturaId: ponteiro.invoiceId, pagador });
            recusado = classificarRecusa(e).classe;
            // Problema nosso ou desconhecido: o evento falha e o Stripe o manda
            // de novo mais tarde, que é a nossa nova tentativa. Dado do pagador:
            // repetir não adianta; a mensalidade fica gravada sem boleto, o
            // Gerente vê na aba Assinatura, corrige e clica em "Gerar novo boleto".
            if (recusado !== 'pagador') throw e;
          }
        }
        fatura = await lerFatura(deps.stripe, ponteiro.invoiceId);
      }
    }
    const dados = linhaDaFatura(fatura, conta, gravado?.vence_em ?? null);
    if (dados) linha = await deps.gravar(dados);
  }

  return { resultado: 'feito', conta, assinatura: subId, faturaEnviada, gerado, recusado, linha };
}

// -----------------------------------------------------------------------------
// O que o Gerente pede (edge function cobranca-boleto)
// -----------------------------------------------------------------------------

export interface AssinarDeps {
  stripe: StripeLike;
  gravar(linha: LinhaDoBoleto): Promise<BoletoGravado>;
  registrarRecusa: RegistrarRecusa;
}

export interface PedidoDeAssinatura {
  contaId: string;
  clienteId: string;
  itens: Array<{ price: string; quantity: number }>;
  /** Id do código promocional (promo_...), já conferido. */
  codigoPromocional: string | null;
  pagador: BillingDetailsRow;
  metadata: Record<string, string>;
  /**
   * Amarra a criação: clique duplo cria UMA assinatura. Tem de mudar depois de
   * cada boleto e de cada recusa da Conta.
   */
  chave: string;
}

/** O código promocional não serviu (vencido, já usado): assunto do cupom, não do boleto. */
export function recusaDoCupom(err: unknown): boolean {
  const e = (err ?? {}) as { type?: unknown; message?: unknown };
  return e.type === 'StripeInvalidRequestError' && /promotion|coupon|discount/i.test(String(e.message ?? ''));
}

export type ResultadoDaAssinatura =
  | { situacao: 'boleto'; boleto: BoletoGravado; assinatura: string }
  | { situacao: 'paga_sem_boleto'; assinatura: string };

/** Assinatura nova por boleto, passos 1 e 2 da montagem. */
export async function assinarPorBoleto(deps: AssinarDeps, pedido: PedidoDeAssinatura): Promise<ResultadoDaAssinatura> {
  const recusar = (e: unknown, faturaId: string | null) =>
    recusaDoBoleto(deps.registrarRecusa, e, { contaId: pedido.contaId, momento: 'assinar', faturaId, pagador: pedido.pagador });
  let sub: Obj;
  try {
    sub = await deps.stripe.subscriptions.create(
      {
        customer: pedido.clienteId,
        items: pedido.itens,
        collection_method: 'charge_automatically',
        payment_behavior: 'default_incomplete',
        payment_settings: { payment_method_types: ['boleto'], save_default_payment_method: 'off' },
        ...(pedido.codigoPromocional ? { discounts: [{ promotion_code: pedido.codigoPromocional }] } : {}),
        metadata: { ...pedido.metadata, tenant_id: pedido.contaId, forma: FORMA_BOLETO },
        expand: ['latest_invoice.payment_intent'],
      },
      { idempotencyKey: `${pedido.chave}:assinatura` },
    );
  } catch (e) {
    if (recusaDoCupom(e)) throw e;
    throw await recusar(e, null);
  }
  const subId = idDe(sub.id) as string;
  const fatura = (sub.latest_invoice ?? {}) as Obj;
  const faturaId = idDe(fatura.id);

  // Cupom de 100%: fatura de R$ 0 já paga, assinatura ativa, nenhum boleto.
  if (fatura.status === 'paid' || sub.status === 'active') {
    await passarParaFaturaEnviada(deps.stripe, sub);
    return { situacao: 'paga_sem_boleto', assinatura: subId };
  }

  const pi = idDe(fatura.payment_intent);
  if (!faturaId || !pi) throw new BoletoError('A assinatura foi criada sem fatura para pagar. Nada foi cobrado.', 500);

  try {
    await gerarBoletoNoPagamento(deps.stripe, pi, pedido.pagador, VALIDADE_DO_BOLETO_DIAS, `${pedido.chave}:boleto`);
  } catch (e) {
    if (!pagamentoJaComBoleto(e)) {
      // Sem boleto emitido, cancelar não deixa nada para trás (o cliente não tem o que pagar).
      await deps.stripe.subscriptions.cancel(subId).catch(() => undefined);
      throw await recusar(e, faturaId);
    }
  }

  const relida = await lerFatura(deps.stripe, faturaId);
  const dados = linhaDaFatura(relida, pedido.contaId);
  if (!dados) throw new BoletoError('O boleto foi pedido, mas o Stripe ainda não o mostrou. Abra de novo em alguns minutos.', 502);
  return { situacao: 'boleto', boleto: await deps.gravar(dados), assinatura: subId };
}

export interface GerarNovoDeps {
  stripe: StripeLike;
  /** O boleto em aberto mais recente da Conta (renovação antes da primeira), ou null. */
  boletoEmAberto(contaId: string): Promise<BoletoGravado | null>;
  dadosDaNota(contaId: string): Promise<BillingDetailsRow | null>;
  gravar(linha: LinhaDoBoleto): Promise<BoletoGravado>;
  /** Quantas recusas do Stripe esta fatura já teve. */
  recusasDaFatura(invoiceId: string): Promise<number>;
  registrarRecusa: RegistrarRecusa;
  agora(): Date;
}

export type ResultadoDoNovo =
  | { situacao: 'mesmo'; boleto: BoletoGravado }
  | { situacao: 'novo'; boleto: BoletoGravado }
  | { situacao: 'pago'; boleto: BoletoGravado };

/**
 * "Gerar novo boleto". Valendo: o mesmo (o Stripe não deixa trocar). Vencido:
 * outro na mesma fatura, 5 dias. O primeiro boleto não tem segundo.
 */
export async function gerarNovoBoleto(deps: GerarNovoDeps, contaId: string): Promise<ResultadoDoNovo> {
  const atual = await deps.boletoEmAberto(contaId);
  if (!atual) throw new BoletoError(MSG_SEM_BOLETO, 404, 'sem_boleto');
  if (boletoValendo(atual, deps.agora())) return { situacao: 'mesmo', boleto: atual };

  let fatura = await lerFatura(deps.stripe, atual.stripe_invoice_id);
  const relida = linhaDaFatura(fatura, contaId, atual.vence_em);
  if (relida && relida.p_situacao !== 'aberto') {
    const gravada = await deps.gravar(relida);
    if (gravada.situacao === 'pago') return { situacao: 'pago', boleto: gravada };
    throw new BoletoError(atual.primeira ? MSG_PRIMEIRO_VENCIDO : MSG_SEM_BOLETO, 409, 'sem_boleto');
  }
  if (atual.primeira) throw new BoletoError(MSG_PRIMEIRO_VENCIDO_AGUARDE, 409, 'primeiro_vencido');

  const pi = fatura.payment_intent as Obj | null;
  const boletoNoStripe = pi && typeof pi === 'object' ? boletoDoPagamento(pi) : null;
  // O Stripe pode ainda mostrar um boleto valendo que a nossa linha não viu.
  if (!(boletoNoStripe?.venceEm && Date.parse(boletoNoStripe.venceEm) > deps.agora().getTime())) {
    if (!pi || pi.status !== 'requires_payment_method') {
      throw new BoletoError('O pagamento desta fatura não aceita um boleto novo agora. Tente de novo em alguns minutos.', 409, 'estado');
    }
    const pagador = await deps.dadosDaNota(contaId);
    if (!pagador) throw new BoletoError('Faltam os dados para a nota fiscal da Conta.', 422, 'billing_details_missing');
    const recusas = await deps.recusasDaFatura(atual.stripe_invoice_id);
    try {
      await gerarBoletoNoPagamento(
        deps.stripe,
        idDe(pi) as string,
        pagador,
        VALIDADE_DO_BOLETO_DIAS,
        chaveDoBoleto(atual.stripe_invoice_id, atual.geracoes + 1, recusas),
      );
    } catch (e) {
      if (!pagamentoJaComBoleto(e)) {
        throw await recusaDoBoleto(deps.registrarRecusa, e, {
          contaId, momento: 'gerar_novo', faturaId: atual.stripe_invoice_id, pagador,
        });
      }
    }
    fatura = await lerFatura(deps.stripe, atual.stripe_invoice_id);
  }
  const dados = linhaDaFatura(fatura, contaId, atual.vence_em);
  if (!dados) throw new BoletoError('O boleto foi pedido, mas o Stripe ainda não o mostrou. Abra de novo em alguns minutos.', 502);
  const gravada = await deps.gravar(dados);
  return { situacao: gravada.geracoes > atual.geracoes ? 'novo' : 'mesmo', boleto: gravada };
}

/** O que a tela (sessão 3) recebe de um boleto. Nada de id do Stripe. */
export function boletoParaTela(b: BoletoGravado, agora: Date) {
  const valendo = boletoValendo(b, agora);
  return {
    situacao: b.situacao,
    primeira: b.primeira,
    valor_centavos: b.valor_centavos,
    vence_em: b.vence_em,
    em_atraso_desde: b.em_atraso_desde,
    bloqueia_em: b.primeira ? null : b.bloqueia_em,
    boleto_numero: b.boleto_numero,
    boleto_url: b.boleto_url,
    boleto_pdf: b.boleto_pdf,
    boleto_vence_em: b.boleto_vence_em,
    boleto_valendo: valendo,
    pode_gerar_novo: b.situacao === 'aberto' && !valendo && !b.primeira,
  };
}

// -----------------------------------------------------------------------------
// O estado da Conta no boleto, para as telas (sessão 3)
// -----------------------------------------------------------------------------

/** A linha de public.boletos com as colunas que as telas leem. */
export interface BoletoDaConta extends BoletoGravado {
  pago_em?: string | null;
  created_at?: string | null;
}

/** O que a edge function devolve em { acao: 'estado' }. Nada de id do Stripe. */
export interface EstadoDoBoleto {
  /** A Conta pode assinar por boleto agora (interruptor BOLETO_LIGADO / lista de teste). */
  liberado: boolean;
  /** A assinatura atual da Conta é paga por boleto (ou há um boleto em aberto). */
  forma: 'boleto' | null;
  /** O boleto em aberto que a tela mostra: renovação antes da primeira, vencimento mais antigo. */
  boleto: ReturnType<typeof boletoParaTela> | null;
  /** O boleto mais recente da Conta, para "Pago" e "venceu sem pagamento". */
  ultimo: { situacao: 'aberto' | 'pago' | 'anulado'; primeira: boolean; valor_centavos: number; vence_em: string; pago_em: string | null } | null;
  /** Há renovação vencida sem pagamento: os adicionais ficam travados (boleto_em_atraso). */
  em_atraso: boolean;
  /** Há renovação que passou do bloqueio (boleto_trava_acesso). */
  bloqueado: boolean;
  /** Quantos boletos de mensalidade estão em aberto: o acesso só volta com todos pagos. */
  renovacoes_em_aberto: number;
}

/**
 * O boleto vale para a Conta de hoje? Renovação só da assinatura atual: a de uma
 * assinatura encerrada não tranca quem assinou de novo (mesma regra de
 * boleto_trava_acesso e boleto_em_atraso, migração 20261215000001). O primeiro
 * boleto vale sempre: a assinatura dele pode ainda não ser a da Conta.
 * Assinatura atual já encerrada no Stripe: pagar a renovação dela não reativa
 * nada (medido no ensaio), então a tela também não a oferece; a Conta assina de
 * novo.
 */
export function boletoDaAssinaturaAtual(
  l: Pick<BoletoGravado, 'primeira' | 'stripe_subscription_id'>,
  assinaturaAtual: string | null,
  statusDaAssinatura: string | null = null,
): boolean {
  if (l.primeira) return true;
  if (statusDaAssinatura === 'canceled' || statusDaAssinatura === 'incomplete_expired') return false;
  return !assinaturaAtual || l.stripe_subscription_id === assinaturaAtual;
}

/**
 * O estado da Conta, só com as linhas dela. As mesmas regras de
 * boleto_em_atraso e boleto_trava_acesso (colunas calculadas no banco), lidas
 * da própria linha: a tela e a trava não discordam.
 */
export function estadoParaTela(
  linhas: BoletoDaConta[],
  assinaturaAtual: string | null,
  liberado: boolean,
  agora: Date,
  statusDaAssinatura: string | null = null,
): EstadoDoBoleto {
  const t = agora.getTime();
  const abertos = linhas
    .filter((l) => l.situacao === 'aberto' && boletoDaAssinaturaAtual(l, assinaturaAtual, statusDaAssinatura))
    .sort((a, b) => Number(a.primeira) - Number(b.primeira) || Date.parse(a.vence_em) - Date.parse(b.vence_em));
  const renovacoes = abertos.filter((l) => !l.primeira);
  const recentes = [...linhas].sort(
    (a, b) => Date.parse(b.created_at ?? b.vence_em) - Date.parse(a.created_at ?? a.vence_em),
  );
  const u = recentes[0] ?? null;
  return {
    liberado,
    forma: abertos.length > 0 || (!!assinaturaAtual && linhas.some((l) => l.stripe_subscription_id === assinaturaAtual))
      ? 'boleto'
      : null,
    boleto: abertos[0] ? boletoParaTela(abertos[0], agora) : null,
    ultimo: u
      ? { situacao: u.situacao, primeira: u.primeira, valor_centavos: u.valor_centavos, vence_em: u.vence_em, pago_em: u.pago_em ?? null }
      : null,
    em_atraso: renovacoes.some((l) => Date.parse(l.em_atraso_desde) <= t),
    bloqueado: renovacoes.some((l) => Date.parse(l.bloqueia_em) <= t),
    renovacoes_em_aberto: renovacoes.length,
  };
}
