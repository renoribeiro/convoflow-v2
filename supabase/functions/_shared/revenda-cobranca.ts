// =============================================================================
// revenda-cobranca — a cobrança da Revenda no Stripe (Revenda, fase F4)
// =============================================================================
// Decisão dos donos (opção B, 01/12/2026):
//   - A Revenda paga R$ 299 por mês pela marca (um preço só, para todas) mais
//     um preço de atacado por Conta de cliente ATIVA.
//   - Preço de atacado (decisão de 16/12/2026): UM preço padrão para todas as
//     Revendas (revenda_atacado_padrao; price do produto "Conta de cliente"
//     com metadata.revenda_atacado = 'padrao'), que o Superadmin pode trocar
//     numa Revenda (preço próprio, marcado com metadata.revenda_id; o molde é
//     o "Atendente extra" de cada Conta). Sem preço próprio, vale o padrão.
//     Trocar o padrão troca o item de toda Revenda que segue o padrão, sem
//     proporcional (vale da próxima fatura). Sem padrão e sem preço próprio,
//     a assinatura não é criada.
//   - Uma assinatura por Revenda, com dois itens: a marca (quantidade 1) e
//     "Conta de cliente" (quantidade = Contas ativas, as que a Revenda não
//     suspendeu). A quantidade muda SEM proporcional: Conta criada no meio do
//     mês entra na fatura seguinte; Conta suspensa sai da fatura seguinte.
//   - As Contas de cliente não têm assinatura. A nota fiscal sai para a
//     Revenda, com os dados fiscais dela.
//   - Pago e atrasado passam pela porta da F5 (revenda_definir_pagamento,
//     origem 'stripe'): a tolerância de 7 dias e o bloqueio seguem sozinhos.
//     Só eventos de FATURA mudam a situação: fatura paga marca em dia; falha
//     de pagamento marca em atraso. Os botões do Superadmin ficam para
//     corrigir à mão.
//
// Sem Deno e sem import por URL: o Vitest importa (src/lib/revenda/cobranca.test.ts).
// As orquestrações recebem o Stripe e o banco por parâmetro.
// =============================================================================

import { USO_TIPO } from './agentes-ia-addon.ts';
import { sincronizarAgentesDaRevenda } from './agentes-ia-revenda.ts';
import { dataBr, ultimoDiaDoPeriodo } from './nfse/descricao.ts';
import { diaEmFortaleza } from './nfse/regras.ts';
import { TODOS_OS_DADOS, faltasNosDadosDaNota, fraseDasFaltas, motivoDoErroDaNota } from './nfse/revenda-nota.ts';

export const MARCA_CENTAVOS = 29_900;
export const PRODUTO_MARCA_NOME = 'Marca da Revenda';
export const PRODUTO_CONTA_NOME = 'Conta de cliente';
export const KIND_MARCA = 'revenda_marca';
export const KIND_CONTA = 'revenda_conta';
export const KIND_ASSINATURA = 'revenda';
/** metadata.revenda_atacado do preço padrão (o preço próprio leva metadata.revenda_id). */
export const MARCA_DO_PADRAO = 'padrao';

/** Segredos das funções (o mesmo jeito de STRIPE_PRODUCT_ATTENDANT). */
export const ENV_PRECO_MARCA = 'STRIPE_PRICE_REVENDA_MARCA';
export const ENV_PRODUTO_CONTA = 'STRIPE_PRODUCT_REVENDA_CONTA';
export const ENV_PORTAL = 'STRIPE_PORTAL_REVENDA';
/** "1" liga a nota fiscal da Revenda. Sem ele (o teste), a nota fica desligada. */
export const ENV_NOTA_LIGADA = 'REVENDA_NFSE_LIGADA';

/** Preço de atacado por Conta, por mês, em centavos: de R$ 1,00 a R$ 1.000,00. */
export const ATACADO_MIN_CENTAVOS = 100;
export const ATACADO_MAX_CENTAVOS = 100_000;

/** Nenhuma mudança da assinatura da Revenda gera proporcional. */
export const SEM_PROPORCIONAL = 'none' as const;

/** Assinatura cujos itens podem mudar agora. */
export const SITUACOES_QUE_SINCRONIZAM: readonly string[] = ['active', 'trialing', 'past_due', 'unpaid'];
/** Assinatura encerrada: nada mais é cobrado. */
export const SITUACOES_ENCERRADAS: readonly string[] = ['canceled', 'incomplete_expired'];
/** Situações em que a fatura paga NÃO tira a Revenda do atraso (outra fatura segue aberta). */
export const SITUACOES_COM_DIVIDA: readonly string[] = ['past_due', 'unpaid', 'incomplete'];
/** Situações em que a falha de pagamento põe a Revenda em atraso. */
export const SITUACOES_EM_ATRASO: readonly string[] = ['past_due', 'unpaid'];

export const EVENTOS_FATURA_PAGA = ['invoice.paid', 'invoice.payment_succeeded'] as const;
export const EVENTO_FALHA = 'invoice.payment_failed';

export const MSG = {
  naoConfigurado:
    'A cobrança das Revendas ainda não está ligada no servidor (faltam o preço da marca e o produto "Conta de cliente" no Stripe).',
  semTermos:
    'A marca desta Revenda ainda não está ligada. Informe o endereço dos Termos de Uso dela em "Editar marca" e ligue a marca antes de criar a assinatura.',
  semPreco:
    'Não há preço de atacado por Conta para esta Revenda. Defina o preço padrão (Administração, Marcas) ou um preço só desta Revenda antes de criar a assinatura.',
  semPadrao: 'Ainda não há preço padrão por Conta. Defina o preço padrão antes de voltar esta Revenda para ele.',
  semDadosFiscais: 'Preencha os dados fiscais da Revenda (os da nota) antes de criar a assinatura.',
  semCartao:
    'A Revenda ainda não cadastrou o cartão. Peça para ela abrir o painel da Revenda, aba Pagamento, e tocar em "Cadastrar cartão". Depois crie a assinatura de novo.',
  cartaoRecusado:
    'O cartão da Revenda recusou a primeira cobrança. Nada foi criado. Peça para ela trocar o cartão no painel (aba Pagamento) e tente de novo.',
  jaTemAssinatura: 'Esta Revenda já tem uma assinatura que cobra. Nada foi criado.',
  outraRevenda: 'A assinatura gravada nesta Revenda é de outra Revenda no Stripe. Nada foi alterado.',
  semAssinatura: 'Esta Revenda ainda não tem assinatura.',
  semCliente: 'A cobrança desta Revenda ainda não começou: não há cartão para atualizar.',
  soSuperadmin: 'Só o Superadmin faz isto.',
  soRevenda: 'Só a própria Revenda, com login ativo, faz isto.',
  semPendente: 'Não há fatura em aberto.',
} as const;

// -----------------------------------------------------------------------------
// Formas mínimas do Stripe
// -----------------------------------------------------------------------------

type Obj = Record<string, unknown>;

export interface PriceLike {
  id?: string | null;
  product?: string | { id?: string | null } | null;
  active?: boolean | null;
  currency?: string | null;
  unit_amount?: number | null;
  recurring?: { interval?: string | null; interval_count?: number | null } | null;
  metadata?: Record<string, unknown> | null;
}
export interface ItemLike {
  id?: string | null;
  quantity?: number | null;
  price?: PriceLike | null;
}
export interface SubscriptionLike {
  id?: string | null;
  status?: string | null;
  customer?: string | { id?: string | null } | null;
  metadata?: Record<string, unknown> | null;
  items?: { data?: ItemLike[] | null } | null;
  current_period_end?: number | null;
  cancel_at_period_end?: boolean | null;
  latest_invoice?: string | Obj | null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ehUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** O id de um campo que pode vir como texto ou como objeto expandido. */
export function idDe(v: unknown): string | null {
  if (typeof v === 'string' && v) return v;
  if (v && typeof v === 'object' && typeof (v as Obj).id === 'string' && (v as Obj).id) return (v as Obj).id as string;
  return null;
}
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const unixParaIso = (v: unknown): string | null => {
  const n = num(v);
  return n === null ? null : new Date(n * 1000).toISOString();
};

export function produtoDe(price: PriceLike | null | undefined): string | null {
  return idDe(price?.product ?? null);
}

/** Itens de "Conta de cliente" (pelo PRODUTO: cada Revenda tem o seu preço). */
export function itensDeConta(sub: SubscriptionLike | null | undefined, produtoConta: string): ItemLike[] {
  return (sub?.items?.data ?? []).filter((i) => produtoDe(i?.price) === produtoConta);
}
/** Itens da marca (pelo PREÇO único de R$ 299). */
export function itensDaMarca(sub: SubscriptionLike | null | undefined, precoMarca: string): ItemLike[] {
  return (sub?.items?.data ?? []).filter((i) => i?.price?.id === precoMarca);
}

/** Quantas Contas de cliente a assinatura cobra hoje. */
export function contasNaAssinatura(sub: SubscriptionLike | null | undefined, produtoConta: string): number {
  let total = 0;
  for (const i of itensDeConta(sub, produtoConta)) {
    const q = i?.quantity;
    if (typeof q === 'number' && Number.isFinite(q) && q > 0) total += Math.floor(q);
  }
  return total;
}

// -----------------------------------------------------------------------------
// Preço de atacado
// -----------------------------------------------------------------------------

export type ChecagemDeCentavos = { ok: true; valor: number } | { ok: false; erro: string };

export function validarAtacado(entrada: unknown): ChecagemDeCentavos {
  const n = typeof entrada === 'number' ? entrada : typeof entrada === 'string' && entrada.trim() ? Number(entrada) : NaN;
  if (!Number.isFinite(n) || !Number.isInteger(n)) return { ok: false, erro: 'Informe o preço em centavos, um número inteiro.' };
  if (n < ATACADO_MIN_CENTAVOS || n > ATACADO_MAX_CENTAVOS) {
    return { ok: false, erro: 'O preço por Conta de cliente vai de R$ 1,00 a R$ 1.000,00 por mês.' };
  }
  return { ok: true, valor: n };
}

/**
 * O preço salvo serve para cobrar esta Revenda? null = serve; texto = o motivo.
 * Serve o preço próprio DESTA Revenda ou o preço padrão (que não é de Revenda nenhuma).
 */
export function conferirPrecoDeAtacado(price: PriceLike | null | undefined, produtoConta: string, revendaId: string): string | null {
  if (!price?.id) return 'O preço salvo não existe no Stripe.';
  if (produtoDe(price) !== produtoConta) return 'O preço salvo não é do produto "Conta de cliente".';
  if (price.active === false) return 'O preço salvo foi arquivado no Stripe.';
  if ((price.currency ?? '').toLowerCase() !== 'brl') return 'O preço salvo não é em reais.';
  if (price.recurring?.interval !== 'month' || (price.recurring?.interval_count ?? 1) !== 1) return 'O preço salvo não é mensal.';
  const padrao = price.metadata?.revenda_atacado === MARCA_DO_PADRAO && !price.metadata?.revenda_id;
  if (!padrao && price.metadata?.revenda_id !== revendaId) return 'O preço salvo é de outra Revenda.';
  if (typeof price.unit_amount !== 'number' || price.unit_amount <= 0) return 'O preço salvo não tem valor.';
  return null;
}

export function parametrosDoPrecoDeAtacado(e: { produtoConta: string; revendaId: string; revendaNome: string | null; centavos: number }) {
  return {
    product: e.produtoConta,
    currency: 'brl',
    unit_amount: e.centavos,
    recurring: { interval: 'month' as const },
    nickname: `${PRODUTO_CONTA_NOME} · ${e.revendaNome ?? e.revendaId}`.slice(0, 250),
    metadata: { revenda_id: e.revendaId, convoflow_kind: KIND_CONTA },
  };
}

/** O preço padrão: no produto "Conta de cliente", sem Revenda, marcado como padrão. */
export function parametrosDoPrecoPadrao(e: { produtoConta: string; centavos: number }) {
  return {
    product: e.produtoConta,
    currency: 'brl',
    unit_amount: e.centavos,
    recurring: { interval: 'month' as const },
    nickname: `${PRODUTO_CONTA_NOME} · preço padrão`,
    metadata: { convoflow_kind: KIND_CONTA, revenda_atacado: MARCA_DO_PADRAO },
  };
}

export type OrigemDoPreco = 'proprio' | 'padrao';

/** O preço que vale para uma Revenda: o próprio ou, sem ele, o padrão. null = nenhum. */
export function precoQueVale(
  gravada: { atacado_centavos: number | null; atacado_price_id: string | null } | null,
  padrao: { centavos: number | null; priceId: string | null } | null,
): { centavos: number; priceId: string; origem: OrigemDoPreco } | null {
  if (gravada?.atacado_price_id && typeof gravada.atacado_centavos === 'number') {
    return { centavos: gravada.atacado_centavos, priceId: gravada.atacado_price_id, origem: 'proprio' };
  }
  if (padrao?.priceId && typeof padrao.centavos === 'number') return { centavos: padrao.centavos, priceId: padrao.priceId, origem: 'padrao' };
  return null;
}

// -----------------------------------------------------------------------------
// Itens da assinatura
// -----------------------------------------------------------------------------

export type OperacaoDeItem =
  | { op: 'criar'; price: string; quantity: number }
  | { op: 'quantidade'; itemId: string; quantity: number }
  | { op: 'trocar_preco'; itemId: string; price: string; quantity: number }
  | { op: 'remover'; itemId: string };

/**
 * O que fazer para a assinatura cobrar a marca (1) e `contas` Contas de
 * cliente ao preço `precoAtacado`. Só toca nos itens da marca e de "Conta de
 * cliente"; tudo sem proporcional (quem executa passa SEM_PROPORCIONAL).
 * Quantidade 0 fica como item com 0 (a fatura mostra "0 Contas").
 */
export function planejarItens(
  sub: SubscriptionLike | null | undefined,
  e: { precoMarca: string; produtoConta: string; precoAtacado: string; contas: number },
): OperacaoDeItem[] {
  const ops: OperacaoDeItem[] = [];
  const contas = Math.max(0, Math.floor(e.contas));

  const [marca, ...marcasDemais] = itensDaMarca(sub, e.precoMarca).filter((i) => idDe(i));
  if (!marca) ops.push({ op: 'criar', price: e.precoMarca, quantity: 1 });
  else {
    if ((marca.quantity ?? 0) !== 1) ops.push({ op: 'quantidade', itemId: idDe(marca) as string, quantity: 1 });
    for (const outro of marcasDemais) ops.push({ op: 'remover', itemId: idDe(outro) as string });
  }

  const deConta = itensDeConta(sub, e.produtoConta).filter((i) => idDe(i));
  const fica = deConta.find((i) => i.price?.id === e.precoAtacado) ?? deConta[0];
  if (!fica) {
    ops.push({ op: 'criar', price: e.precoAtacado, quantity: contas });
    return ops;
  }
  const itemId = idDe(fica) as string;
  // Trocar o preço de um item faz o Stripe voltar a quantidade para 1 quando ela
  // não vai junto (visto no teste dos donos, 02/12/2026: 2 Contas viraram 1).
  // Por isso a troca leva sempre a quantidade certa, e não há passo separado.
  if (fica.price?.id !== e.precoAtacado) ops.push({ op: 'trocar_preco', itemId, price: e.precoAtacado, quantity: contas });
  else if ((fica.quantity ?? 0) !== contas) ops.push({ op: 'quantidade', itemId, quantity: contas });
  for (const outro of deConta) if (outro !== fica) ops.push({ op: 'remover', itemId: idDe(outro) as string });
  return ops;
}

/** Parâmetros da assinatura nova. Primeira cobrança na hora; se o cartão recusar, nada é criado. */
export function parametrosDaAssinatura(e: {
  clienteId: string;
  revendaId: string;
  revendaNome: string;
  precoMarca: string;
  precoAtacado: string;
  contas: number;
}) {
  return {
    customer: e.clienteId,
    items: [
      { price: e.precoMarca, quantity: 1 },
      { price: e.precoAtacado, quantity: Math.max(0, Math.floor(e.contas)) },
    ],
    collection_method: 'charge_automatically' as const,
    payment_behavior: 'error_if_incomplete' as const,
    proration_behavior: SEM_PROPORCIONAL,
    description: `Revenda ${e.revendaNome}: marca e Contas de cliente`.slice(0, 500),
    metadata: { convoflow_kind: KIND_ASSINATURA, revenda_id: e.revendaId },
  };
}

// -----------------------------------------------------------------------------
// Quem pode o quê
// -----------------------------------------------------------------------------

export type Acao =
  | 'resumo'
  | 'definir_atacado'
  | 'usar_atacado_padrao'
  | 'padrao'
  | 'definir_atacado_padrao'
  | 'criar_assinatura'
  | 'sincronizar'
  | 'portal'
  | 'pagar_pendente'
  | 'nota_pdf';
export const ACOES: readonly Acao[] = [
  'resumo', 'definir_atacado', 'usar_atacado_padrao', 'padrao', 'definir_atacado_padrao',
  'criar_assinatura', 'sincronizar', 'portal', 'pagar_pendente', 'nota_pdf',
];
/** Ações do Superadmin que valem para todas as Revendas (sem Revenda no pedido). */
const SEM_REVENDA: readonly Acao[] = ['padrao', 'definir_atacado_padrao'];

export class RecusaDaCobranca extends Error {
  status: number;
  codigo: string;
  constructor(status: number, codigo: string, mensagem: string) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
  }
}

export interface QuemChama {
  superadmin: boolean;
  /** A Revenda do login (só perfil de Revenda ATIVO). */
  revendaId: string | null;
}

/**
 * A Revenda sobre a qual a ação vale. Superadmin: a pedida, nas ações dele e
 * no resumo. Revenda: só a própria, no resumo, no portal e em pagar.
 * Qualquer outro caso: recusa (o mesmo texto para Revenda que não existe e
 * Revenda de outro: nada se descobre pela recusa).
 */
export function alvoDaAcao(acao: unknown, quem: QuemChama, pedida: unknown): { acao: Acao; revendaId: string | null } {
  if (typeof acao !== 'string' || !(ACOES as readonly string[]).includes(acao)) {
    throw new RecusaDaCobranca(400, 'acao', 'Ação desconhecida.');
  }
  const a = acao as Acao;
  const pedidaOk = pedida === undefined || pedida === null || pedida === '' ? null : ehUuid(pedida) ? pedida : 'invalida';
  if (pedidaOk === 'invalida') throw new RecusaDaCobranca(400, 'pedido', 'Revenda inválida.');

  const doSuperadmin: Acao[] = [
    'resumo', 'definir_atacado', 'usar_atacado_padrao', 'padrao', 'definir_atacado_padrao', 'criar_assinatura', 'sincronizar', 'nota_pdf',
  ];
  const daRevenda: Acao[] = ['resumo', 'portal', 'pagar_pendente', 'nota_pdf'];

  if (quem.superadmin) {
    if (!doSuperadmin.includes(a)) throw new RecusaDaCobranca(403, 'sem_permissao', MSG.soRevenda);
    if (SEM_REVENDA.includes(a)) return { acao: a, revendaId: null };
    if (!pedidaOk && a !== 'sincronizar') throw new RecusaDaCobranca(400, 'pedido', 'Diga qual Revenda.');
    return { acao: a, revendaId: pedidaOk };
  }
  if (quem.revendaId && ehUuid(quem.revendaId)) {
    if (!daRevenda.includes(a)) throw new RecusaDaCobranca(403, 'sem_permissao', MSG.soSuperadmin);
    if (pedidaOk && pedidaOk !== quem.revendaId) throw new RecusaDaCobranca(403, 'sem_permissao', MSG.soRevenda);
    return { acao: a, revendaId: quem.revendaId };
  }
  throw new RecusaDaCobranca(403, 'sem_permissao', MSG.soRevenda);
}

// -----------------------------------------------------------------------------
// Webhook: a fatura e a situação da Revenda
// -----------------------------------------------------------------------------

/** "Hoje" em Fortaleza, AAAA-MM-DD. */
export function hojeEmFortaleza(agora: Date): string {
  return diaEmFortaleza(agora);
}

/** O dia (em Fortaleza) em que a fatura começou a ser cobrada, nunca depois de hoje. */
export function diaDoAtraso(fatura: Obj, agora: Date): string {
  const transicoes = (fatura.status_transitions ?? {}) as Obj;
  const quando = num(transicoes.finalized_at) ?? num(fatura.created);
  const hoje = hojeEmFortaleza(agora);
  if (quando === null) return hoje;
  const dia = diaEmFortaleza(new Date(quando * 1000));
  return dia > hoje ? hoje : dia;
}

/** A Revenda dona do evento, pela metadata (quando o banco não respondeu ou não achou o cliente). */
export function revendaDaMetadata(event: { data?: { object?: unknown } | null }): string | null {
  const obj = (event?.data?.object ?? {}) as Obj;
  const candidatas = [
    obj.metadata,
    (obj.subscription_details as Obj | undefined)?.metadata,
    ((obj.parent as Obj | undefined)?.subscription_details as Obj | undefined)?.metadata,
  ];
  for (const m of candidatas) {
    const meta = (m ?? null) as Obj | null;
    if (meta && meta.convoflow_kind === KIND_ASSINATURA && ehUuid(meta.revenda_id)) return meta.revenda_id;
  }
  return null;
}

/** O cliente do Stripe que o evento cita. */
export function clienteDoEvento(event: { type?: unknown; data?: { object?: unknown } | null }): string | null {
  const obj = (event?.data?.object ?? {}) as Obj;
  const c = idDe(obj.customer);
  if (c) return c;
  const tipo = typeof event?.type === 'string' ? event.type : '';
  if (tipo.startsWith('customer.') && !tipo.startsWith('customer.subscription.') && typeof obj.id === 'string' && obj.id.startsWith('cus_')) {
    return obj.id;
  }
  return null;
}

/**
 * É evento de Revenda? Primeiro pelo cliente gravado no banco; se o banco
 * falhar ou não achar, pela metadata. null = não é (segue o caminho das Contas,
 * intocado).
 */
export async function revendaDoEvento(
  event: { type?: unknown; data?: { object?: unknown } | null },
  porCliente: (clienteId: string) => Promise<string | null>,
  log?: (msg: string) => void,
): Promise<string | null> {
  const cliente = clienteDoEvento(event);
  if (cliente) {
    try {
      const r = await porCliente(cliente);
      if (r) return r;
    } catch (e) {
      log?.(`revenda do cliente não consultada: ${(e as Error)?.message ?? e}`);
    }
  }
  return revendaDaMetadata(event);
}

export interface LinhaDaFatura {
  stripe_invoice_id: string;
  revenda_id: string;
  numero: string | null;
  situacao: 'draft' | 'open' | 'paid' | 'void' | 'uncollectible';
  motivo: string | null;
  valor_centavos: number;
  pago_centavos: number;
  moeda: string;
  periodo_inicio: string | null;
  periodo_fim: string | null;
  contas_cobradas: number | null;
  criada_no_stripe: string | null;
  paga_em: string | null;
  falhou_em: string | null;
  tentativas: number;
  proporcional: boolean;
  link_fatura: string | null;
  link_pdf: string | null;
  /** O que o webhook grava. Depois da primeira situação, só a fila muda a nota (gatilho no banco). */
  nota_status: 'desligada' | 'sem_nota' | 'aguardando_emissao' | null;
  nota_pedido: PedidoDaNota | null;
  /** O texto do serviço da nota (taxa da marca, período, Contas cobradas). */
  nota_descricao: string | null;
  atualizada_em: string;
}

interface LinhaDoStripe {
  amount?: number | null;
  quantity?: number | null;
  proration?: boolean | null;
  period?: { start?: number | null; end?: number | null } | null;
  price?: PriceLike | null;
  metadata?: Record<string, unknown> | null;
  pricing?: { price_details?: { price?: string | null; product?: string | null } | null } | null;
}

function produtoDaLinha(l: LinhaDoStripe): string | null {
  return produtoDe(l.price) ?? l.pricing?.price_details?.product ?? null;
}
function precoDaLinha(l: LinhaDoStripe): string | null {
  return idDe(l.price) ?? l.pricing?.price_details?.price ?? null;
}

/** O que as linhas da fatura dizem: Contas cobradas, período, proporcional e os valores da marca e por Conta. */
export function leituraDasLinhas(fatura: Obj, e: { produtoConta: string; precoMarca: string; produtoAgentesIa?: string | null }) {
  const linhas = (((fatura.lines as Obj | undefined)?.data ?? []) as LinhaDoStripe[]).filter((l) => l && typeof l === 'object');
  let contas: number | null = null;
  let inicio: string | null = null;
  let fim: string | null = null;
  let proporcional = false;
  let marcaCentavos: number | null = null;
  let contasCentavos: number | null = null;
  const agentesIa: AgentesIaNaFatura = { contas: 0, cobrado: false, ajuste: false, usoCentavos: 0 };
  for (const l of linhas) {
    if (l.metadata?.convoflow_kind === USO_TIPO) {
      agentesIa.usoCentavos += num(l.amount) ?? 0;
      continue;
    }
    if (l.proration === true) proporcional = true;
    if (e.produtoAgentesIa && produtoDaLinha(l) === e.produtoAgentesIa) {
      if (l.proration === true) agentesIa.ajuste = true;
      else agentesIa.contas += num(l.quantity) ?? 0;
      if ((num(l.amount) ?? 0) > 0) agentesIa.cobrado = true;
    }
    if (produtoDaLinha(l) === e.produtoConta && l.proration !== true) {
      contas = (contas ?? 0) + (num(l.quantity) ?? 0);
      if (num(l.amount) !== null) contasCentavos = (contasCentavos ?? 0) + (num(l.amount) as number);
    }
    if (precoDaLinha(l) === e.precoMarca && l.proration !== true) {
      if (num(l.amount) !== null) marcaCentavos = (marcaCentavos ?? 0) + (num(l.amount) as number);
      if (l.period) {
        inicio = unixParaIso(l.period.start);
        fim = unixParaIso(l.period.end);
      }
    }
  }
  // Preço por Conta só quando a conta fecha certinho (todas pelo mesmo preço).
  const contaCentavos = contas && contasCentavos !== null && contasCentavos % contas === 0 ? contasCentavos / contas : null;
  return { contas, inicio, fim, proporcional, marcaCentavos, contaCentavos, agentesIa };
}

/** O que a fatura da Revenda cobra dos Agentes de IA das Contas dela. */
export interface AgentesIaNaFatura {
  /** Contas de cliente com o complemento no mês. */
  contas: number;
  cobrado: boolean;
  /** Há valor proporcional: alguma Conta ligou no meio do mês. */
  ajuste: boolean;
  /** O gasto repassado (linhas "Uso do Agente de IA"). */
  usoCentavos: number;
}

// --------------------------------------------------------------- nota fiscal

export interface DadosFiscaisDaRevenda {
  person_type: 'cpf' | 'cnpj';
  tax_id: string;
  legal_name: string;
  cep: string;
  street: string;
  number: string;
  complement: string | null;
  district: string;
  city: string;
  city_ibge_code: string | null;
  state: string;
  invoice_email: string;
}

/** O pedido da nota, no formato do `emitir` da função de NFS-e (sem o número, que a fila reserva). */
export interface PedidoDaNota {
  competencia: string;
  valorCentavos: number;
  descricao: string;
  tomador: {
    tipo: 'cpf' | 'cnpj';
    documento: string;
    nome: string;
    email: string;
    endereco: { cMun: string | null; cep: string; logradouro: string; numero: string; complemento: string; bairro: string };
  };
}

/** "R$ 1.299,00" com espaço comum (o texto vai para o XML da nota). */
export function reaisNaNota(centavos: number): string {
  const inteiro = Math.floor(Math.abs(centavos) / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const resto = String(Math.abs(centavos) % 100).padStart(2, '0');
  return `R$ ${inteiro},${resto}`;
}

/**
 * O texto do serviço da nota da Revenda, no molde da nota da Conta (sem hífen
 * nem travessão): a licença com a taxa da marca, o período e as Contas de
 * cliente cobradas (com o preço por Conta, quando a fatura diz).
 */
export function descricaoDaNotaDaRevenda(e: {
  inicio: string | null;
  fim: string | null;
  contas: number | null;
  marcaCentavos?: number | null;
  contaCentavos?: number | null;
  agentesIa?: AgentesIaNaFatura | null;
}): string {
  const taxa = typeof e.marcaCentavos === 'number' && e.marcaCentavos > 0 ? ` com taxa da marca de ${reaisNaNota(e.marcaCentavos)}` : '';
  const frases = [`Licença de uso do software ConvoFlow para revenda com marca própria, assinatura mensal${taxa}.`];
  if (e.inicio && e.fim) frases.push(`Período de ${dataBr(e.inicio)} a ${ultimoDiaDoPeriodo(e.fim)}.`);
  if (e.contas !== null) {
    const preco = e.contas > 0 && typeof e.contaCentavos === 'number' ? `, a ${reaisNaNota(e.contaCentavos)} cada` : '';
    frases.push(`Contas de cliente cobradas: ${e.contas}${preco}.`);
  }
  const ia = e.agentesIa;
  if (ia?.cobrado) frases.push(ia.contas > 0 ? `Agentes de IA: ${ia.contas} ${ia.contas === 1 ? 'Conta' : 'Contas'}.` : 'Agentes de IA.');
  if (ia?.cobrado && ia.ajuste) frases.push('Inclui ajuste proporcional dos Agentes de IA.');
  if (ia && ia.usoCentavos > 0) frases.push(`Uso do Agente de IA: ${reaisNaNota(ia.usoCentavos)}.`);
  return frases.join(' ');
}

export function pedidoDaNotaDaRevenda(
  f: { paga_em: string; pago_centavos: number; periodo_inicio: string | null; periodo_fim: string | null; contas_cobradas: number | null },
  d: DadosFiscaisDaRevenda,
  descricao?: string,
): PedidoDaNota {
  return {
    competencia: diaEmFortaleza(new Date(f.paga_em)),
    valorCentavos: f.pago_centavos,
    descricao: descricao ?? descricaoDaNotaDaRevenda({ inicio: f.periodo_inicio, fim: f.periodo_fim, contas: f.contas_cobradas }),
    tomador: {
      tipo: d.person_type,
      documento: d.tax_id,
      nome: d.legal_name,
      email: d.invoice_email,
      endereco: {
        cMun: d.city_ibge_code,
        cep: d.cep,
        logradouro: d.street,
        numero: d.number,
        complemento: d.complement ?? '',
        bairro: d.district,
      },
    },
  };
}

const SITUACOES_DE_FATURA = ['draft', 'open', 'paid', 'void', 'uncollectible'] as const;

/** A linha de revenda_faturas a partir da fatura RELIDA no Stripe. */
export function linhaDaFatura(
  fatura: Obj,
  e: {
    revendaId: string;
    produtoConta: string;
    precoMarca: string;
    produtoAgentesIa?: string | null;
    falhouAgora: boolean;
    agora: Date;
    notaLigada: boolean;
    dados: DadosFiscaisDaRevenda | null;
  },
): LinhaDaFatura | null {
  const id = idDe(fatura.id);
  const situacao = fatura.status as LinhaDaFatura['situacao'];
  if (!id || !(SITUACOES_DE_FATURA as readonly string[]).includes(situacao)) return null;
  const linhas = leituraDasLinhas(fatura, e);
  const transicoes = (fatura.status_transitions ?? {}) as Obj;
  const pago = num(fatura.amount_paid) ?? 0;
  const pagaEm = situacao === 'paid' ? unixParaIso(transicoes.paid_at) ?? e.agora.toISOString() : null;
  let notaStatus: LinhaDaFatura['nota_status'] = null;
  let notaPedido: PedidoDaNota | null = null;
  let notaDescricao: string | null = null;
  if (situacao === 'paid' && pagaEm) {
    notaStatus = pago <= 0 ? 'sem_nota' : e.notaLigada ? 'aguardando_emissao' : 'desligada';
    if (pago > 0) {
      notaDescricao = descricaoDaNotaDaRevenda({
        inicio: linhas.inicio,
        fim: linhas.fim,
        contas: linhas.contas,
        marcaCentavos: linhas.marcaCentavos,
        contaCentavos: linhas.contaCentavos,
        agentesIa: linhas.agentesIa,
      });
    }
    if (pago > 0 && e.dados) {
      notaPedido = pedidoDaNotaDaRevenda(
        { paga_em: pagaEm, pago_centavos: pago, periodo_inicio: linhas.inicio, periodo_fim: linhas.fim, contas_cobradas: linhas.contas },
        e.dados,
        notaDescricao ?? undefined,
      );
    }
  }
  const link = typeof fatura.hosted_invoice_url === 'string' && fatura.hosted_invoice_url.startsWith('https://') ? fatura.hosted_invoice_url : null;
  const pdf = typeof fatura.invoice_pdf === 'string' && fatura.invoice_pdf.startsWith('https://') ? fatura.invoice_pdf : null;
  return {
    stripe_invoice_id: id,
    revenda_id: e.revendaId,
    numero: typeof fatura.number === 'string' ? fatura.number : null,
    situacao,
    motivo: typeof fatura.billing_reason === 'string' ? fatura.billing_reason : null,
    valor_centavos: Math.max(0, num(fatura.amount_due) ?? num(fatura.total) ?? 0),
    pago_centavos: Math.max(0, pago),
    moeda: typeof fatura.currency === 'string' ? fatura.currency : 'brl',
    periodo_inicio: linhas.inicio,
    periodo_fim: linhas.fim,
    contas_cobradas: linhas.contas,
    criada_no_stripe: unixParaIso(fatura.created),
    paga_em: pagaEm,
    falhou_em: e.falhouAgora && situacao === 'open' ? e.agora.toISOString() : null,
    tentativas: Math.max(0, num(fatura.attempt_count) ?? 0),
    proporcional: linhas.proporcional,
    link_fatura: link,
    link_pdf: pdf,
    nota_status: notaStatus,
    nota_pedido: notaPedido,
    nota_descricao: notaDescricao,
    atualizada_em: e.agora.toISOString(),
  };
}

export type DecisaoDoPagamento =
  | { mudar: 'em_dia' }
  | { mudar: 'em_atraso'; desde: string }
  | { mudar: null; motivo: string };

/**
 * Fatura paga → em dia (se a assinatura não tem outra fatura em atraso).
 * Falha de pagamento → em atraso, desde o dia em que a fatura começou a ser
 * cobrada (se a fatura relida segue aberta e a assinatura está em atraso).
 * Qualquer outro evento: não muda nada. A releitura protege de evento
 * reentregue fora de ordem: uma falha antiga de uma fatura já paga não faz nada.
 */
export function decidirPagamento(
  tipo: string,
  fatura: Obj | null,
  situacaoDaAssinatura: string | null,
  agora: Date,
): DecisaoDoPagamento {
  if (!fatura) return { mudar: null, motivo: 'sem fatura' };
  if ((EVENTOS_FATURA_PAGA as readonly string[]).includes(tipo)) {
    if (fatura.status !== 'paid') return { mudar: null, motivo: `fatura ${String(fatura.status)}` };
    if (situacaoDaAssinatura && SITUACOES_COM_DIVIDA.includes(situacaoDaAssinatura)) {
      return { mudar: null, motivo: `assinatura ${situacaoDaAssinatura}` };
    }
    return { mudar: 'em_dia' };
  }
  if (tipo === EVENTO_FALHA) {
    if (fatura.status !== 'open') return { mudar: null, motivo: `fatura ${String(fatura.status)}` };
    if (!situacaoDaAssinatura || !SITUACOES_EM_ATRASO.includes(situacaoDaAssinatura)) {
      return { mudar: null, motivo: `assinatura ${situacaoDaAssinatura ?? 'não encontrada'}` };
    }
    return { mudar: 'em_atraso', desde: diaDoAtraso(fatura, agora) };
  }
  return { mudar: null, motivo: 'evento sem efeito no pagamento' };
}

export interface DepsDoWebhook {
  retrieveInvoice: (id: string) => Promise<Obj>;
  /** Relê a assinatura; null quando ela não existe mais no Stripe. */
  retrieveSubscription: (id: string) => Promise<SubscriptionLike | null>;
  assinaturaGravada: (revendaId: string) => Promise<{ stripe_subscription_id: string | null } | null>;
  /**
   * Grava no quadro SÓ se a linha ainda tem a assinatura lida (`atual`; null =
   * linha sem assinatura). Se ela mudou no meio, não grava nada: compara e troca.
   */
  atualizarAssinatura: (revendaId: string, atual: string | null, patch: Record<string, unknown>) => Promise<void>;
  gravarFatura: (linha: LinhaDaFatura) => Promise<void>;
  dadosFiscais: (revendaId: string) => Promise<DadosFiscaisDaRevenda | null>;
  /** A porta da F5, com origem 'stripe'. */
  definirPagamento: (revendaId: string, situacao: 'em_dia' | 'em_atraso', desde: string | null) => Promise<void>;
  produtoConta: string;
  precoMarca: string;
  /** O produto "Agentes de IA", para o texto da nota. */
  produtoAgentesIa?: string | null;
  notaLigada: boolean;
  agora: () => Date;
}

export interface ResultadoDoWebhook {
  revendaId: string;
  fatura: string | null;
  situacaoDaFatura: string | null;
  assinatura: string | null;
  situacaoDaAssinatura: string | null;
  pagamento: DecisaoDoPagamento;
}

/**
 * Um evento de Revenda: relê a fatura e a assinatura, grava as duas e decide
 * o pagamento. Idempotente (o estado vem sempre da releitura). Erros do Stripe
 * ou do banco LANÇAM: o webhook responde 500 e o Stripe reenvia.
 */
export async function tratarEventoDaRevenda(
  event: { type?: unknown; created?: unknown; data?: { object?: unknown } | null },
  revendaId: string,
  deps: DepsDoWebhook,
): Promise<ResultadoDoWebhook> {
  const tipo = typeof event?.type === 'string' ? event.type : '';
  const obj = (event?.data?.object ?? {}) as Obj;
  const agora = deps.agora();

  let fatura: Obj | null = null;
  if (tipo.startsWith('invoice.') && idDe(obj.id)) {
    fatura = await deps.retrieveInvoice(idDe(obj.id) as string);
  }

  const subId =
    (fatura ? idDe(fatura.subscription) ?? idDe(((fatura.parent as Obj | undefined)?.subscription_details as Obj | undefined)?.subscription) : null) ??
    (tipo.startsWith('customer.subscription.') ? idDe(obj.id) : null) ??
    (tipo.startsWith('checkout.session.') ? idDe(obj.subscription) : null);

  let sub: SubscriptionLike | null = null;
  if (subId) {
    sub = await deps.retrieveSubscription(subId);
    const dona = sub?.metadata?.revenda_id;
    if (sub && dona !== revendaId) {
      // Assinatura que não é desta Revenda: não grava nada.
      return {
        revendaId, fatura: fatura ? idDe(fatura.id) : null, situacaoDaFatura: (fatura?.status as string) ?? null,
        assinatura: subId, situacaoDaAssinatura: sub.status ?? null,
        pagamento: { mudar: null, motivo: 'assinatura de outra Revenda' },
      };
    }
  }

  if (fatura && fatura.status !== 'draft') {
    const linha = linhaDaFatura(fatura, {
      revendaId,
      produtoConta: deps.produtoConta,
      precoMarca: deps.precoMarca,
      produtoAgentesIa: deps.produtoAgentesIa,
      falhouAgora: tipo === EVENTO_FALHA,
      agora,
      notaLigada: deps.notaLigada,
      dados: fatura.status === 'paid' ? await deps.dadosFiscais(revendaId) : null,
    });
    if (linha) await deps.gravarFatura(linha);
  }

  if (sub?.id) {
    const gravada = await deps.assinaturaGravada(revendaId);
    // Só a assinatura gravada atualiza o quadro. Linha sem assinatura adota uma
    // assinatura VIVA desta Revenda (a resposta da criação se perdeu), sempre
    // com o cliente dela; assinatura encerrada nunca é adotada (ex.: a que o
    // script de teste cancelou depois de zerar a linha).
    const mesma = !!gravada?.stripe_subscription_id && gravada.stripe_subscription_id === sub.id;
    const adota = !!gravada && !gravada.stripe_subscription_id && !!idDe(sub.customer) && !SITUACOES_ENCERRADAS.includes(sub.status ?? '');
    if (mesma || adota) {
      await deps.atualizarAssinatura(revendaId, adota ? null : sub.id, {
        ...(adota ? { stripe_customer_id: idDe(sub.customer) } : {}),
        stripe_subscription_id: sub.id,
        assinatura_situacao: sub.status ?? null,
        periodo_fim: unixParaIso(sub.current_period_end),
        quantidade_cobrada: contasNaAssinatura(sub, deps.produtoConta),
        atualizada_em: agora.toISOString(),
      });
    }
  }

  const pagamento = decidirPagamento(tipo, fatura, sub?.status ?? null, agora);
  if (pagamento.mudar === 'em_dia') await deps.definirPagamento(revendaId, 'em_dia', null);
  if (pagamento.mudar === 'em_atraso') await deps.definirPagamento(revendaId, 'em_atraso', pagamento.desde);

  return {
    revendaId,
    fatura: fatura ? idDe(fatura.id) : null,
    situacaoDaFatura: (fatura?.status as string) ?? null,
    assinatura: sub?.id ?? subId ?? null,
    situacaoDaAssinatura: sub?.status ?? null,
    pagamento,
  };
}

// -----------------------------------------------------------------------------
// Orquestração das ações (Stripe e banco por parâmetro)
// -----------------------------------------------------------------------------

// deno-lint-ignore no-explicit-any
export type StripeLike = any;
// deno-lint-ignore no-explicit-any
export type DbLike = { from: (t: string) => any; rpc: (fn: string, args?: Record<string, unknown>) => any };

export interface DepsDaCobranca {
  stripe: StripeLike;
  db: DbLike;
  precoMarca: string | null;
  produtoConta: string | null;
  portalConfig: string | null;
  /**
   * A próxima fatura da assinatura (POST /v1/invoices/create_preview). O
   * "upcoming" antigo foi aposentado pelo Stripe e a biblioteca fixada aqui
   * ainda não tem o novo: quem liga passa a chamada pronta.
   */
  previaDaFatura?: (subscriptionId: string) => Promise<Obj>;
  /** Endereço do site para o retorno do portal. */
  siteUrl: string;
  usuarioId: string | null;
  agora: () => Date;
  log?: (nivel: 'info' | 'warn' | 'error', msg: string, extra?: Record<string, unknown>) => void;
  /** O ambiente da nota fiscal (NFSE_AMBIENTE): as telas mostram a nota deste ambiente. */
  ambienteDaNota?: 'restrita' | 'producao' | null;
  /** Link assinado (curto) de um arquivo do bucket privado notas-fiscais. */
  linkDoArquivo?: (caminho: string, segundos: number) => Promise<string>;
  /** Os Agentes de IA das Contas da Revenda (agentes-ia-revenda.ts). null: o banco ainda não tem. */
  agentesIa?: (revendaId: string) => Promise<{ produtoId: string | null; precoId: string | null; contas: number } | null>;
}

export interface AssinaturaGravada {
  revenda_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  assinatura_situacao: string | null;
  atacado_centavos: number | null;
  atacado_price_id: string | null;
  quantidade_cobrada: number | null;
  periodo_fim: string | null;
  sincronizar_pedido_em: string | null;
  sincronizada_em: string | null;
  ultimo_erro: string | null;
}

const COLUNAS =
  'revenda_id, stripe_customer_id, stripe_subscription_id, assinatura_situacao, atacado_centavos, atacado_price_id, quantidade_cobrada, periodo_fim, sincronizar_pedido_em, sincronizada_em, ultimo_erro';

/**
 * A janela da chave de idempotência do Stripe: protege do clique duplo (o
 * mesmo pedido em segundos devolve a mesma resposta) sem prender um pedido
 * diferente por 24 horas (o Stripe recusa chave repetida com outros dados).
 */
export function janelaDeDezMinutos(agora: Date): string {
  return String(Math.floor(agora.getTime() / 600_000));
}

function naoExiste(e: unknown): boolean {
  return (e as { code?: unknown } | null)?.code === 'resource_missing';
}
function erroDoBanco(onde: string, error: { message?: string } | null | undefined): void {
  if (error) throw new RecusaDaCobranca(500, 'interno', `Falha ao ${onde}: ${error.message ?? 'erro do banco'}`);
}

async function lerRevenda(db: DbLike, revendaId: string): Promise<{ id: string; nome: string }> {
  const { data, error } = await db.from('revendas').select('id, nome').eq('id', revendaId).maybeSingle();
  erroDoBanco('ler a Revenda', error);
  if (!data) throw new RecusaDaCobranca(404, 'nao_encontrada', 'Revenda não encontrada.');
  return data as { id: string; nome: string };
}

export async function lerAssinatura(db: DbLike, revendaId: string): Promise<AssinaturaGravada | null> {
  const { data, error } = await db.from('revenda_assinaturas').select(COLUNAS).eq('revenda_id', revendaId).maybeSingle();
  erroDoBanco('ler a cobrança da Revenda', error);
  return (data as AssinaturaGravada | null) ?? null;
}

/**
 * Grava na linha da Revenda: UPDATE e, se ela ainda não existe, INSERT. Não é
 * upsert de propósito: no upsert o PostgreSQL confere os CHECKs na linha
 * proposta (só com as colunas do patch) antes de achar a existente, e um
 * patch só com a assinatura cai em "assinatura sem cliente".
 */
async function gravarAssinatura(db: DbLike, revendaId: string, patch: Record<string, unknown>, agora: Date): Promise<void> {
  const linha = { ...patch, atualizada_em: agora.toISOString() };
  const { data, error } = await db.from('revenda_assinaturas').update(linha).eq('revenda_id', revendaId).select('revenda_id');
  erroDoBanco('gravar a cobrança da Revenda', error);
  if (Array.isArray(data) && data.length > 0) return;
  const { error: insErr } = await db.from('revenda_assinaturas').insert({ revenda_id: revendaId, ...linha });
  if (insErr?.code === '23505') {
    // Outro pedido criou a linha no meio: atualiza nela.
    const { error: de2 } = await db.from('revenda_assinaturas').update(linha).eq('revenda_id', revendaId);
    erroDoBanco('gravar a cobrança da Revenda', de2);
    return;
  }
  erroDoBanco('gravar a cobrança da Revenda', insErr);
}

export interface PadraoGravado {
  centavos: number | null;
  priceId: string | null;
  mudadoEm: string | null;
}

/** O preço padrão gravado. Sem a tabela (banco sem a 20261218000001), não há padrão. */
export async function lerPadrao(db: DbLike): Promise<PadraoGravado> {
  const { data, error } = await db.from('revenda_atacado_padrao').select('atacado_centavos, atacado_price_id, mudado_em').eq('id', true).maybeSingle();
  if (error && !['42P01', 'PGRST205'].includes((error as { code?: string }).code ?? '')) erroDoBanco('ler o preço padrão', error);
  const l = (data ?? null) as { atacado_centavos: number | null; atacado_price_id: string | null; mudado_em: string | null } | null;
  return { centavos: l?.atacado_centavos ?? null, priceId: l?.atacado_price_id ?? null, mudadoEm: l?.mudado_em ?? null };
}

async function contasAtivas(db: DbLike, revendaId: string): Promise<number> {
  const { data, error } = await db.rpc('revenda_contas_cobradas', { p_revenda: revendaId });
  erroDoBanco('contar as Contas ativas', error);
  return typeof data === 'number' ? data : 0;
}

async function lerDadosFiscais(db: DbLike, revendaId: string): Promise<DadosFiscaisDaRevenda | null> {
  const { data, error } = await db
    .from('revenda_dados_fiscais')
    .select('person_type, tax_id, legal_name, cep, street, number, complement, district, city, city_ibge_code, state, invoice_email')
    .eq('revenda_id', revendaId)
    .maybeSingle();
  erroDoBanco('ler os dados fiscais da Revenda', error);
  return (data as DadosFiscaisDaRevenda | null) ?? null;
}

function exigirConfiguracao(deps: DepsDaCobranca): { precoMarca: string; produtoConta: string } {
  if (!deps.precoMarca || !deps.produtoConta) throw new RecusaDaCobranca(409, 'nao_configurado', MSG.naoConfigurado);
  return { precoMarca: deps.precoMarca, produtoConta: deps.produtoConta };
}

/** O cliente do Stripe da Revenda; cria na primeira vez (nome e email da nota, se houver). */
async function garantirCliente(deps: DepsDaCobranca, revenda: { id: string; nome: string }): Promise<string> {
  const gravada = await lerAssinatura(deps.db, revenda.id);
  const dados = await lerDadosFiscais(deps.db, revenda.id);
  const nome = dados?.legal_name ?? revenda.nome;
  if (gravada?.stripe_customer_id) {
    if (dados) {
      await deps.stripe.customers.update(gravada.stripe_customer_id, { name: nome, email: dados.invoice_email });
    }
    return gravada.stripe_customer_id;
  }
  const cliente = await deps.stripe.customers.create(
    {
      name: nome,
      ...(dados ? { email: dados.invoice_email } : {}),
      preferred_locales: ['pt-BR'],
      metadata: { convoflow_kind: KIND_ASSINATURA, revenda_id: revenda.id },
    },
    { idempotencyKey: `convoflow-revenda-cliente:${revenda.id}:${janelaDeDezMinutos(deps.agora())}` },
  );
  if (!cliente?.id) throw new RecusaDaCobranca(502, 'stripe', 'O Stripe não devolveu o cliente criado.');
  await gravarAssinatura(deps.db, revenda.id, { stripe_customer_id: cliente.id }, deps.agora());
  return cliente.id;
}

/** O cartão padrão do cliente, se houver: { marca, final }. */
export async function cartaoDoCliente(stripe: StripeLike, clienteId: string): Promise<{ id: string; marca: string | null; final: string | null } | null> {
  const cliente = await stripe.customers.retrieve(clienteId, { expand: ['invoice_settings.default_payment_method'] });
  if (!cliente || cliente.deleted) return null;
  const pm = cliente.invoice_settings?.default_payment_method;
  const id = idDe(pm);
  if (!id) return null;
  const card = pm && typeof pm === 'object' ? (pm as Obj).card as Obj | undefined : undefined;
  return { id, marca: typeof card?.brand === 'string' ? card.brand : null, final: typeof card?.last4 === 'string' ? card.last4 : null };
}

async function executarOperacoes(stripe: StripeLike, subId: string, ops: OperacaoDeItem[]): Promise<void> {
  for (const o of ops) {
    switch (o.op) {
      case 'criar':
        await stripe.subscriptionItems.create({ subscription: subId, price: o.price, quantity: o.quantity, proration_behavior: SEM_PROPORCIONAL });
        break;
      case 'quantidade':
        await stripe.subscriptionItems.update(o.itemId, { quantity: o.quantity, proration_behavior: SEM_PROPORCIONAL });
        break;
      case 'trocar_preco':
        await stripe.subscriptionItems.update(o.itemId, { price: o.price, quantity: o.quantity, proration_behavior: SEM_PROPORCIONAL });
        break;
      case 'remover':
        await stripe.subscriptionItems.del(o.itemId, { proration_behavior: SEM_PROPORCIONAL });
        break;
    }
  }
}

// ------------------------------------------------------------ sincronizar

export type ResultadoDaSincronia =
  | { revendaId: string; resultado: 'sincronizada'; contas: number; operacoes: OperacaoDeItem['op'][]; limpou: boolean }
  | { revendaId: string; resultado: 'encerrada' | 'aguardando' | 'erro'; detalhe: string };

/** Acerta a quantidade (e o preço) de uma Revenda. Nunca lança: o erro vai para a linha. */
export async function sincronizarUma(
  deps: DepsDaCobranca,
  linha: { revenda_id: string; stripe_subscription_id: string; atacado_price_id: string | null; pedido_em: string | null; contas: number },
): Promise<ResultadoDaSincronia> {
  const marcar = async (quantidade: number | null, situacao: string | null, periodoFim: string | null, erro: string | null) => {
    const { data, error } = await deps.db.rpc('revenda_cobranca_sincronizada', {
      p_revenda: linha.revenda_id,
      p_pedido_em: linha.pedido_em,
      p_quantidade: quantidade,
      p_situacao: situacao,
      p_periodo_fim: periodoFim,
      p_erro: erro,
    });
    if (error) throw new Error(`gravar a sincronia: ${error.message}`);
    return data === true;
  };
  try {
    const { precoMarca, produtoConta } = exigirConfiguracao(deps);
    if (!linha.atacado_price_id) {
      await marcar(null, null, null, MSG.semPreco);
      return { revendaId: linha.revenda_id, resultado: 'erro', detalhe: MSG.semPreco };
    }
    let sub: SubscriptionLike;
    try {
      sub = await deps.stripe.subscriptions.retrieve(linha.stripe_subscription_id);
    } catch (e) {
      if (!naoExiste(e)) throw e;
      await marcar(null, 'canceled', null, null);
      return { revendaId: linha.revenda_id, resultado: 'encerrada', detalhe: 'assinatura não existe mais no Stripe' };
    }
    if (sub?.metadata?.revenda_id !== linha.revenda_id) {
      await marcar(null, null, null, MSG.outraRevenda);
      return { revendaId: linha.revenda_id, resultado: 'erro', detalhe: MSG.outraRevenda };
    }
    const status = sub.status ?? '';
    const periodoFim = unixParaIso(sub.current_period_end);
    if (SITUACOES_ENCERRADAS.includes(status)) {
      await marcar(contasNaAssinatura(sub, produtoConta), status, periodoFim, null);
      return { revendaId: linha.revenda_id, resultado: 'encerrada', detalhe: status };
    }
    if (!SITUACOES_QUE_SINCRONIZAM.includes(status)) {
      // incompleta ou pausada: fica pendente; o cron tenta de novo.
      await marcar(contasNaAssinatura(sub, produtoConta), status, periodoFim, `assinatura ${status}: a quantidade espera`);
      return { revendaId: linha.revenda_id, resultado: 'aguardando', detalhe: status };
    }
    const ops = planejarItens(sub, { precoMarca, produtoConta, precoAtacado: linha.atacado_price_id, contas: linha.contas });
    await executarOperacoes(deps.stripe, linha.stripe_subscription_id, ops);
    const ia = await deps.agentesIa?.(linha.revenda_id);
    const mexeuNaIa = ia ? await sincronizarAgentesDaRevenda(deps.stripe, linha.stripe_subscription_id, sub as never, ia) : false;
    const relida: SubscriptionLike = ops.length || mexeuNaIa ? await deps.stripe.subscriptions.retrieve(linha.stripe_subscription_id) : sub;
    const contas = contasNaAssinatura(relida, produtoConta);
    const limpou = await marcar(contas, relida.status ?? status, unixParaIso(relida.current_period_end) ?? periodoFim, null);
    deps.log?.('info', 'cobrança da Revenda sincronizada', { revenda: linha.revenda_id, contas, ops: ops.map((o) => o.op) });
    return { revendaId: linha.revenda_id, resultado: 'sincronizada', contas, operacoes: ops.map((o) => o.op), limpou };
  } catch (e) {
    const detalhe = (e as Error)?.message ?? String(e);
    deps.log?.('error', 'cobrança da Revenda não sincronizada', { revenda: linha.revenda_id, erro: detalhe });
    try {
      await marcar(null, null, null, detalhe.slice(0, 500));
    } catch {
      // o pedido fica; o cron tenta de novo
    }
    return { revendaId: linha.revenda_id, resultado: 'erro', detalhe };
  }
}

/** Sincroniza o que está pendente (ou só a Revenda pedida). */
export async function sincronizar(deps: DepsDaCobranca, revendaId: string | null): Promise<{ resultados: ResultadoDaSincronia[] }> {
  const { data, error } = await deps.db.rpc('revenda_cobranca_a_sincronizar', revendaId ? { p_revenda: revendaId } : {});
  erroDoBanco('ler o que falta sincronizar', error);
  const linhas = (Array.isArray(data) ? data : []) as Array<{
    revenda_id: string; stripe_subscription_id: string; atacado_price_id: string | null; pedido_em: string | null; contas: number;
  }>;
  const resultados: ResultadoDaSincronia[] = [];
  for (const l of linhas) resultados.push(await sincronizarUma(deps, l));
  return { resultados };
}

// ------------------------------------------------------- preço de atacado

export async function definirAtacado(
  deps: DepsDaCobranca,
  revendaId: string,
  centavosEntrada: unknown,
  nota: unknown,
): Promise<{ mudou: boolean; centavos: number; sincronia: ResultadoDaSincronia | null }> {
  const { produtoConta } = exigirConfiguracao(deps);
  const c = validarAtacado(centavosEntrada);
  if (!c.ok) throw new RecusaDaCobranca(400, 'preco', c.erro);
  const revenda = await lerRevenda(deps.db, revendaId);
  const gravada = await lerAssinatura(deps.db, revendaId);

  if (gravada?.atacado_centavos === c.valor && gravada.atacado_price_id) {
    return { mudou: false, centavos: c.valor, sincronia: null };
  }

  const novo = await deps.stripe.prices.create(
    parametrosDoPrecoDeAtacado({ produtoConta, revendaId, revendaNome: revenda.nome, centavos: c.valor }),
  );
  if (!novo?.id) throw new RecusaDaCobranca(502, 'stripe', 'O Stripe não devolveu o preço criado.');

  const agora = deps.agora();
  try {
    await gravarAssinatura(deps.db, revendaId, { atacado_centavos: c.valor, atacado_price_id: novo.id }, agora);
  } catch (e) {
    try {
      await deps.stripe.prices.update(novo.id, { active: false });
    } catch {
      // fica órfão e inofensivo
    }
    throw e;
  }
  const texto = typeof nota === 'string' ? nota.trim().slice(0, 500) : '';
  const { error: regErr } = await deps.db.from('revenda_atacado_registro').insert({
    revenda_id: revendaId,
    preco_antes: gravada?.atacado_centavos ?? null,
    preco_depois: c.valor,
    price_id_antes: gravada?.atacado_price_id ?? null,
    price_id_depois: novo.id,
    feito_por: deps.usuarioId,
    nota: texto || null,
  });
  if (regErr) deps.log?.('error', 'histórico do preço de atacado não gravado', { revenda: revendaId, erro: regErr.message });

  // Assinatura viva: troca o preço no item agora, sem proporcional (vale da próxima fatura).
  let sincronia: ResultadoDaSincronia | null = null;
  if (gravada?.stripe_subscription_id) {
    sincronia = await sincronizarUma(deps, {
      revenda_id: revendaId,
      stripe_subscription_id: gravada.stripe_subscription_id,
      atacado_price_id: novo.id,
      pedido_em: gravada.sincronizar_pedido_em,
      contas: await contasAtivas(deps.db, revendaId),
    });
  }
  const anterior = gravada?.atacado_price_id;
  const itemTrocou = !gravada?.stripe_subscription_id || sincronia?.resultado === 'sincronizada' || sincronia?.resultado === 'encerrada';
  if (anterior && anterior !== novo.id && itemTrocou) {
    try {
      await deps.stripe.prices.update(anterior, { active: false });
    } catch (e) {
      deps.log?.('warn', 'preço de atacado anterior não arquivado', { revenda: revendaId, erro: (e as Error)?.message });
    }
  }
  return { mudou: true, centavos: c.valor, sincronia };
}

// ---------------------------------------------------------- preço padrão

/** As Revendas com assinatura que seguem o padrão (sem preço próprio). */
async function seguidoresComAssinatura(db: DbLike): Promise<string[]> {
  const { data, error } = await db
    .from('revenda_assinaturas')
    .select('revenda_id, assinatura_situacao')
    .is('atacado_price_id', null)
    .not('stripe_subscription_id', 'is', null);
  erroDoBanco('ler as Revendas que seguem o padrão', error);
  return ((data ?? []) as Array<{ revenda_id: string; assinatura_situacao: string | null }>)
    .filter((l) => !SITUACOES_ENCERRADAS.includes(l.assinatura_situacao ?? ''))
    .map((l) => l.revenda_id);
}

/**
 * Troca o preço padrão: cria o preço novo no Stripe, grava (o gatilho do
 * banco marca para sincronizar toda Revenda que segue o padrão) e sincroniza
 * na hora. O preço antigo só é arquivado quando todas trocaram; se alguma
 * falhar, o cron refaz e o antigo fica ativo (arquivar não mexe em quem já usa).
 */
export async function definirAtacadoPadrao(
  deps: DepsDaCobranca,
  centavosEntrada: unknown,
  nota: unknown,
): Promise<{ mudou: boolean; centavos: number; seguem: number; sincronizadas: number; pendentes: number }> {
  const { produtoConta } = exigirConfiguracao(deps);
  const c = validarAtacado(centavosEntrada);
  if (!c.ok) throw new RecusaDaCobranca(400, 'preco', c.erro);
  const atual = await lerPadrao(deps.db);
  if (atual.centavos === c.valor && atual.priceId) return { mudou: false, centavos: c.valor, seguem: 0, sincronizadas: 0, pendentes: 0 };

  const novo = await deps.stripe.prices.create(parametrosDoPrecoPadrao({ produtoConta, centavos: c.valor }));
  if (!novo?.id) throw new RecusaDaCobranca(502, 'stripe', 'O Stripe não devolveu o preço criado.');
  const agora = deps.agora();
  const { data: mudou, error } = await deps.db
    .from('revenda_atacado_padrao')
    .update({ atacado_centavos: c.valor, atacado_price_id: novo.id, mudado_por: deps.usuarioId, mudado_em: agora.toISOString() })
    .eq('id', true)
    .select('id');
  if (error || !Array.isArray(mudou) || mudou.length !== 1) {
    try {
      await deps.stripe.prices.update(novo.id, { active: false });
    } catch {
      // fica órfão e inofensivo
    }
    erroDoBanco('gravar o preço padrão', error ?? { message: 'a linha do preço padrão não existe' });
  }
  const texto = typeof nota === 'string' ? nota.trim().slice(0, 500) : '';
  const { error: regErr } = await deps.db.from('revenda_atacado_registro').insert({
    revenda_id: null,
    padrao: true,
    preco_antes: atual.centavos,
    preco_depois: c.valor,
    price_id_antes: atual.priceId,
    price_id_depois: novo.id,
    feito_por: deps.usuarioId,
    nota: texto || null,
  });
  if (regErr) deps.log?.('error', 'histórico do preço padrão não gravado', { erro: regErr.message });

  const seguidores = await seguidoresComAssinatura(deps.db);
  const { resultados } = seguidores.length ? await sincronizar(deps, null) : { resultados: [] as ResultadoDaSincronia[] };
  const ok = resultados.filter((r) => seguidores.includes(r.revendaId) && (r.resultado === 'sincronizada' || r.resultado === 'encerrada'));
  const pendentes = seguidores.length - ok.length;
  if (atual.priceId && atual.priceId !== novo.id && pendentes === 0) {
    try {
      await deps.stripe.prices.update(atual.priceId, { active: false });
    } catch (e) {
      deps.log?.('warn', 'preço padrão anterior não arquivado', { erro: (e as Error)?.message });
    }
  }
  deps.log?.('info', 'preço padrão da Revenda trocado', { centavos: c.valor, seguem: seguidores.length, pendentes });
  return { mudou: true, centavos: c.valor, seguem: seguidores.length, sincronizadas: ok.length, pendentes };
}

/** A Revenda deixa o preço próprio e volta a seguir o padrão (vale da próxima fatura). */
export async function usarAtacadoPadrao(
  deps: DepsDaCobranca,
  revendaId: string,
  nota: unknown,
): Promise<{ mudou: boolean; centavos: number; sincronia: ResultadoDaSincronia | null }> {
  exigirConfiguracao(deps);
  await lerRevenda(deps.db, revendaId);
  const padrao = await lerPadrao(deps.db);
  if (!padrao.priceId || padrao.centavos === null) throw new RecusaDaCobranca(409, 'sem_padrao', MSG.semPadrao);
  const gravada = await lerAssinatura(deps.db, revendaId);
  if (!gravada?.atacado_price_id) return { mudou: false, centavos: padrao.centavos, sincronia: null };

  await gravarAssinatura(deps.db, revendaId, { atacado_centavos: null, atacado_price_id: null }, deps.agora());
  const texto = typeof nota === 'string' ? nota.trim().slice(0, 500) : '';
  const { error: regErr } = await deps.db.from('revenda_atacado_registro').insert({
    revenda_id: revendaId,
    preco_antes: gravada.atacado_centavos,
    preco_depois: null,
    price_id_antes: gravada.atacado_price_id,
    price_id_depois: null,
    feito_por: deps.usuarioId,
    nota: texto || null,
  });
  if (regErr) deps.log?.('error', 'histórico do preço de atacado não gravado', { revenda: revendaId, erro: regErr.message });

  let sincronia: ResultadoDaSincronia | null = null;
  if (gravada.stripe_subscription_id) {
    sincronia = await sincronizarUma(deps, {
      revenda_id: revendaId,
      stripe_subscription_id: gravada.stripe_subscription_id,
      atacado_price_id: padrao.priceId,
      pedido_em: gravada.sincronizar_pedido_em,
      contas: await contasAtivas(deps.db, revendaId),
    });
  }
  const itemTrocou = !gravada.stripe_subscription_id || sincronia?.resultado === 'sincronizada' || sincronia?.resultado === 'encerrada';
  if (itemTrocou) {
    try {
      await deps.stripe.prices.update(gravada.atacado_price_id, { active: false });
    } catch (e) {
      deps.log?.('warn', 'preço próprio anterior não arquivado', { revenda: revendaId, erro: (e as Error)?.message });
    }
  }
  return { mudou: true, centavos: padrao.centavos, sincronia };
}

export interface ResumoDoPadrao {
  configurado: boolean;
  centavos: number | null;
  mudadoEm: string | null;
  /** Revendas sem preço próprio (seguem o padrão). */
  seguem: number;
  /** Revendas com preço próprio. */
  comPrecoProprio: number;
  historico: Array<{ antes: number | null; depois: number | null; em: string; nota: string | null }>;
}

/** O que a tela do preço padrão mostra (só o Superadmin). */
export async function resumoDoPadrao(deps: DepsDaCobranca): Promise<ResumoDoPadrao> {
  const padrao = await lerPadrao(deps.db);
  const { count: revendas, error: e1 } = await deps.db.from('revendas').select('id', { count: 'exact', head: true });
  erroDoBanco('contar as Revendas', e1);
  const { count: proprio, error: e2 } = await deps.db
    .from('revenda_assinaturas').select('revenda_id', { count: 'exact', head: true }).not('atacado_price_id', 'is', null);
  erroDoBanco('contar os preços próprios', e2);
  const { data: hist, error: e3 } = await deps.db
    .from('revenda_atacado_registro')
    .select('preco_antes, preco_depois, feito_em, nota')
    .eq('padrao', true)
    .order('feito_em', { ascending: false })
    .limit(10);
  erroDoBanco('ler o histórico do preço padrão', e3);
  const comPrecoProprio = typeof proprio === 'number' ? proprio : 0;
  return {
    configurado: !!deps.precoMarca && !!deps.produtoConta,
    centavos: padrao.priceId ? padrao.centavos : null,
    mudadoEm: padrao.mudadoEm,
    seguem: Math.max(0, (typeof revendas === 'number' ? revendas : 0) - comPrecoProprio),
    comPrecoProprio,
    historico: ((hist ?? []) as Array<Record<string, unknown>>).map((h) => ({
      antes: typeof h.preco_antes === 'number' ? h.preco_antes : null,
      depois: typeof h.preco_depois === 'number' ? h.preco_depois : null,
      em: String(h.feito_em),
      nota: (h.nota as string | null) ?? null,
    })),
  };
}

// -------------------------------------------------------- criar assinatura

export async function criarAssinatura(
  deps: DepsDaCobranca,
  revendaId: string,
): Promise<{ assinatura: string; situacao: string; contas: number; adotada: boolean }> {
  const { precoMarca, produtoConta } = exigirConfiguracao(deps);
  const revenda = await lerRevenda(deps.db, revendaId);
  // Os clientes dela aceitam os Termos DELA: sem marca ligada (e a marca só liga
  // com o endereço dos Termos), não há o que cobrar.
  const { data: comTermos, error: erroDosTermos } = await deps.db.rpc('revenda_com_termos', { p_revenda: revendaId });
  if (erroDosTermos) throw new Error(`Termos da Revenda: ${erroDosTermos.message}`);
  if (comTermos !== true) throw new RecusaDaCobranca(409, 'sem_termos', MSG.semTermos);
  const gravada = await lerAssinatura(deps.db, revendaId);
  const vale = precoQueVale(gravada, await lerPadrao(deps.db));
  if (!vale) throw new RecusaDaCobranca(409, 'sem_preco', MSG.semPreco);
  // Os dados da nota são conferidos antes da primeira fatura: sem eles, nada é criado.
  const faltas = faltasNosDadosDaNota(await lerDadosFiscais(deps.db, revendaId));
  if (faltas.length) {
    throw new RecusaDaCobranca(409, 'sem_dados_fiscais', faltas.includes(TODOS_OS_DADOS) ? MSG.semDadosFiscais : `${MSG.semDadosFiscais} ${fraseDasFaltas(faltas)}`);
  }

  // Assinatura gravada que ainda cobra: não cria outra.
  if (gravada?.stripe_subscription_id) {
    try {
      const atual: SubscriptionLike = await deps.stripe.subscriptions.retrieve(gravada.stripe_subscription_id);
      if (atual?.status && !SITUACOES_ENCERRADAS.includes(atual.status)) {
        throw new RecusaDaCobranca(409, 'ja_tem', MSG.jaTemAssinatura);
      }
    } catch (e) {
      if (e instanceof RecusaDaCobranca || !naoExiste(e)) throw e;
    }
  }

  let preco: PriceLike | null = null;
  try {
    preco = await deps.stripe.prices.retrieve(vale.priceId);
  } catch (e) {
    if (!naoExiste(e)) throw e;
  }
  const problema = conferirPrecoDeAtacado(preco, produtoConta, revendaId);
  if (problema) {
    const salvar = vale.origem === 'padrao' ? 'Salve o preço padrão de novo.' : 'Salve o preço de novo.';
    throw new RecusaDaCobranca(409, 'preco_invalido', `${problema} ${salvar}`);
  }

  const clienteId = await garantirCliente(deps, revenda);

  // Uma assinatura viva desta Revenda que o banco não gravou (resposta perdida): adota.
  const lista = await deps.stripe.subscriptions.list({ customer: clienteId, status: 'all', limit: 20 });
  const viva = ((lista?.data ?? []) as SubscriptionLike[]).find(
    (s) => s?.metadata?.revenda_id === revendaId && s.status && !SITUACOES_ENCERRADAS.includes(s.status),
  );
  const contas = await contasAtivas(deps.db, revendaId);
  if (viva?.id) {
    await gravarAssinatura(deps.db, revendaId, {
      stripe_subscription_id: viva.id,
      assinatura_situacao: viva.status ?? null,
      periodo_fim: unixParaIso(viva.current_period_end),
      quantidade_cobrada: contasNaAssinatura(viva, produtoConta),
      sincronizar_pedido_em: deps.agora().toISOString(),
    }, deps.agora());
    return { assinatura: viva.id, situacao: viva.status ?? '', contas, adotada: true };
  }

  if (!(await cartaoDoCliente(deps.stripe, clienteId))) throw new RecusaDaCobranca(409, 'sem_cartao', MSG.semCartao);

  let sub: SubscriptionLike;
  try {
    sub = await deps.stripe.subscriptions.create(
      parametrosDaAssinatura({ clienteId, revendaId, revendaNome: revenda.nome, precoMarca, precoAtacado: vale.priceId, contas }),
      { idempotencyKey: `convoflow-revenda-assinatura:${revendaId}:${clienteId}:${vale.priceId}:${contas}:${janelaDeDezMinutos(deps.agora())}` },
    );
  } catch (e) {
    const tipo = (e as { type?: string; code?: string } | null);
    if (tipo?.type === 'StripeCardError' || tipo?.code === 'card_declined' || tipo?.code === 'subscription_payment_intent_requires_action') {
      throw new RecusaDaCobranca(402, 'cartao_recusado', MSG.cartaoRecusado);
    }
    throw e;
  }
  if (!sub?.id) throw new RecusaDaCobranca(502, 'stripe', 'O Stripe não devolveu a assinatura criada.');
  await gravarAssinatura(deps.db, revendaId, {
    stripe_subscription_id: sub.id,
    assinatura_situacao: sub.status ?? null,
    periodo_fim: unixParaIso(sub.current_period_end),
    quantidade_cobrada: contasNaAssinatura(sub, produtoConta),
    // Contas que já tinham os Agentes de IA voltam à assinatura nova pela sincronia.
    sincronizar_pedido_em: deps.agentesIa ? deps.agora().toISOString() : null,
    sincronizada_em: deps.agora().toISOString(),
    ultimo_erro: null,
  }, deps.agora());
  deps.log?.('info', 'assinatura da Revenda criada', { revenda: revendaId, contas, status: sub.status });
  return { assinatura: sub.id, situacao: sub.status ?? '', contas, adotada: false };
}

// --------------------------------------------------------------- portal

export async function abrirPortal(deps: DepsDaCobranca, revendaId: string): Promise<{ url: string }> {
  const revenda = await lerRevenda(deps.db, revendaId);
  const clienteId = await garantirCliente(deps, revenda);
  const volta = `${deps.siteUrl.replace(/\/+$/, '')}/revenda?aba=pagamento`;
  const sessao = await deps.stripe.billingPortal.sessions.create({
    customer: clienteId,
    return_url: volta,
    ...(deps.portalConfig ? { configuration: deps.portalConfig } : {}),
    flow_data: {
      type: 'payment_method_update',
      after_completion: { type: 'redirect', redirect: { return_url: `${volta}&cartao=atualizado` } },
    },
  });
  if (!sessao?.url) throw new RecusaDaCobranca(502, 'stripe', 'O Stripe não devolveu o endereço do portal.');
  return { url: sessao.url };
}

/** Cobra agora, com o cartão padrão, as faturas em aberto da assinatura da Revenda. */
export async function pagarPendente(deps: DepsDaCobranca, revendaId: string): Promise<{ pagas: number; recusadas: number }> {
  const gravada = await lerAssinatura(deps.db, revendaId);
  if (!gravada?.stripe_customer_id || !gravada.stripe_subscription_id) throw new RecusaDaCobranca(409, 'sem_assinatura', MSG.semAssinatura);
  const lista = await deps.stripe.invoices.list({ subscription: gravada.stripe_subscription_id, status: 'open', limit: 10 });
  const abertas = ((lista?.data ?? []) as Obj[]).filter((f) => idDe(f.id));
  if (abertas.length === 0) throw new RecusaDaCobranca(409, 'sem_pendente', MSG.semPendente);
  let pagas = 0;
  let recusadas = 0;
  for (const f of abertas) {
    try {
      const r = await deps.stripe.invoices.pay(idDe(f.id) as string, { off_session: true });
      if (r?.status === 'paid') pagas += 1;
      else recusadas += 1;
    } catch (e) {
      const t = e as { type?: string } | null;
      if (t?.type === 'StripeCardError') recusadas += 1;
      else throw e;
    }
  }
  return { pagas, recusadas };
}

// --------------------------------------------------------------- resumo

export interface ResumoDaCobranca {
  revendaId: string;
  configurado: boolean;
  /** O preço da marca lido do Stripe; null = não deu para ler (a tela não inventa valor). */
  marcaCentavos: number | null;
  /** O preço por Conta que vale (o próprio ou o padrão). */
  atacadoCentavos: number | null;
  /** Só para o Superadmin: de onde vem o preço que vale e o padrão de hoje. */
  atacadoOrigem?: OrigemDoPreco | null;
  padraoCentavos?: number | null;
  contasAtivas: number;
  contasCobradas: number | null;
  dadosFiscais: boolean;
  temCliente: boolean;
  cartao: { marca: string | null; final: string | null } | null;
  assinatura: { situacao: string | null; periodoFim: string | null; cancelaNoFim: boolean } | null;
  proximaFatura: { centavos: number; em: string | null; contas: number | null } | null;
  faturas: Array<{
    id: string;
    numero: string | null;
    situacao: string;
    valorCentavos: number;
    pagoCentavos: number;
    criadaEm: string | null;
    pagaEm: string | null;
    periodoInicio: string | null;
    periodoFim: string | null;
    contas: number | null;
    link: string | null;
    pdf: string | null;
    nota: string | null;
    /** A nota fiscal desta fatura, no ambiente da nota (NFSE_AMBIENTE). */
    notaFiscal: NotaDaFatura | null;
  }>;
  pendente: { sincronizar: boolean; erro: string | null };
  /** Só para o Superadmin. */
  historicoDoPreco?: Array<{ antes: number | null; depois: number | null; em: string; nota: string | null }>;
}

export interface NotaDaFatura {
  /** aguardando_dados | aguardando | emitida | erro | cancelada | desligada | sem_nota */
  situacao: string;
  numero: string | null;
  emitidaEm: string | null;
  /** O que falta (aguardando_dados) ou o motivo do erro, em palavras simples. */
  motivo: string | null;
  temPdf: boolean;
  /** Nota da homologação (sem valor fiscal). */
  teste: boolean;
}

type LinhaDeNota = {
  revenda_fatura_id: string; ambiente: string; status: string; numero_nfse: string | null; emitida_em: string | null;
  pdf_path: string | null; ultimo_erro_codigo: string | null; ultimo_erro_mensagem: string | null;
};

/** A situação da nota que as telas mostram, da fatura e da nota do ambiente. */
export function notaDaFatura(f: { nota_status?: unknown; nota_faltas?: unknown }, n: LinhaDeNota | null, ambiente: string | null): NotaDaFatura | null {
  const s = typeof f.nota_status === 'string' ? f.nota_status : null;
  if (!s) return null;
  const teste = (n?.ambiente ?? ambiente) === 'restrita';
  const base = { numero: null, emitidaEm: null, motivo: null, temPdf: false, teste };
  if (s === 'desligada' || s === 'sem_nota') return { ...base, situacao: s };
  if (s === 'aguardando_dados') {
    const faltas = Array.isArray(f.nota_faltas) ? (f.nota_faltas as string[]) : [TODOS_OS_DADOS];
    return { ...base, situacao: 'aguardando_dados', motivo: fraseDasFaltas(faltas) };
  }
  if (s === 'emitida' || s === 'cancelada' || s === 'cancelar_manual') {
    return { ...base, situacao: s === 'emitida' ? 'emitida' : 'cancelada', numero: n?.numero_nfse ?? null, emitidaEm: n?.emitida_em ?? null, temPdf: !!n?.pdf_path };
  }
  if (s === 'erro' || s === 'certificado_vencido') {
    const motivo = s === 'certificado_vencido'
      ? 'O certificado da empresa está sendo trocado. A nota sai sozinha depois.'
      : motivoDoErroDaNota(n?.ultimo_erro_codigo, n?.ultimo_erro_mensagem);
    return { ...base, situacao: 'erro', motivo };
  }
  return { ...base, situacao: 'aguardando' }; // aguardando_emissao, emitindo
}

export async function resumo(deps: DepsDaCobranca, revendaId: string, comHistorico: boolean): Promise<ResumoDaCobranca> {
  await lerRevenda(deps.db, revendaId);
  const gravada = await lerAssinatura(deps.db, revendaId);
  const ativas = await contasAtivas(deps.db, revendaId);
  const dados = await lerDadosFiscais(deps.db, revendaId);
  const { data: faturas, error } = await deps.db
    .from('revenda_faturas')
    .select('stripe_invoice_id, numero, situacao, valor_centavos, pago_centavos, criada_no_stripe, paga_em, periodo_inicio, periodo_fim, contas_cobradas, link_fatura, link_pdf, nota_status, nota_faltas')
    .eq('revenda_id', revendaId)
    .neq('situacao', 'draft')
    .order('criada_no_stripe', { ascending: false })
    .limit(24);
  erroDoBanco('ler as faturas', error);
  const ids = ((faturas ?? []) as Array<Record<string, unknown>>)
    .filter((f) => typeof f.nota_status === 'string' && !['desligada', 'sem_nota'].includes(f.nota_status as string))
    .map((f) => String(f.stripe_invoice_id));
  const notas = new Map<string, LinhaDeNota>();
  if (ids.length) {
    const { data: ns, error: nErr } = await deps.db
      .from('notas_fiscais')
      .select('revenda_fatura_id, ambiente, status, numero_nfse, emitida_em, pdf_path, ultimo_erro_codigo, ultimo_erro_mensagem')
      .in('revenda_fatura_id', ids);
    erroDoBanco('ler as notas', nErr);
    for (const n of (ns ?? []) as LinhaDeNota[]) {
      if (!deps.ambienteDaNota || n.ambiente === deps.ambienteDaNota) notas.set(n.revenda_fatura_id, n);
    }
  }

  let marcaCentavos: number | null = null;
  const padrao = await lerPadrao(deps.db);
  const vale = precoQueVale(gravada, padrao);
  let cartao: ResumoDaCobranca['cartao'] = null;
  let assinatura: ResumoDaCobranca['assinatura'] = null;
  let proximaFatura: ResumoDaCobranca['proximaFatura'] = null;
  const configurado = !!deps.precoMarca && !!deps.produtoConta;

  if (configurado) {
    try {
      const p = await deps.stripe.prices.retrieve(deps.precoMarca);
      if (typeof p?.unit_amount === 'number') marcaCentavos = p.unit_amount;
    } catch (e) {
      deps.log?.('warn', 'preço da marca não lido', { erro: (e as Error)?.message });
    }
  }
  if (gravada?.stripe_customer_id) {
    const c = await cartaoDoCliente(deps.stripe, gravada.stripe_customer_id);
    cartao = c ? { marca: c.marca, final: c.final } : null;
  }
  if (gravada?.stripe_subscription_id) {
    try {
      const sub: SubscriptionLike = await deps.stripe.subscriptions.retrieve(gravada.stripe_subscription_id);
      assinatura = { situacao: sub.status ?? null, periodoFim: unixParaIso(sub.current_period_end), cancelaNoFim: sub.cancel_at_period_end === true };
      if (sub.status && !SITUACOES_ENCERRADAS.includes(sub.status) && configurado) {
        try {
          const prox = deps.previaDaFatura
            ? await deps.previaDaFatura(gravada.stripe_subscription_id)
            : await deps.stripe.invoices.createPreview({ subscription: gravada.stripe_subscription_id });
          const leitura = leituraDasLinhas(prox as Obj, { produtoConta: deps.produtoConta as string, precoMarca: deps.precoMarca as string });
          proximaFatura = {
            centavos: Math.max(0, num((prox as Obj)?.amount_due) ?? 0),
            em: unixParaIso((prox as Obj)?.next_payment_attempt) ?? unixParaIso((prox as Obj)?.period_end) ?? assinatura.periodoFim,
            contas: leitura.contas,
          };
        } catch (e) {
          deps.log?.('warn', 'próxima fatura não lida', { erro: (e as Error)?.message });
        }
      }
    } catch (e) {
      if (!naoExiste(e)) throw e;
      assinatura = { situacao: 'canceled', periodoFim: null, cancelaNoFim: false };
    }
  }

  const out: ResumoDaCobranca = {
    revendaId,
    configurado,
    marcaCentavos,
    atacadoCentavos: vale?.centavos ?? null,
    contasAtivas: ativas,
    contasCobradas: gravada?.quantidade_cobrada ?? null,
    dadosFiscais: !!dados,
    temCliente: !!gravada?.stripe_customer_id,
    cartao,
    assinatura,
    proximaFatura,
    faturas: ((faturas ?? []) as Array<Record<string, unknown>>).map((f) => ({
      id: String(f.stripe_invoice_id),
      numero: (f.numero as string | null) ?? null,
      situacao: String(f.situacao),
      valorCentavos: Number(f.valor_centavos ?? 0),
      pagoCentavos: Number(f.pago_centavos ?? 0),
      criadaEm: (f.criada_no_stripe as string | null) ?? null,
      pagaEm: (f.paga_em as string | null) ?? null,
      periodoInicio: (f.periodo_inicio as string | null) ?? null,
      periodoFim: (f.periodo_fim as string | null) ?? null,
      contas: typeof f.contas_cobradas === 'number' ? f.contas_cobradas : null,
      link: (f.link_fatura as string | null) ?? null,
      pdf: (f.link_pdf as string | null) ?? null,
      nota: (f.nota_status as string | null) ?? null,
      notaFiscal: notaDaFatura(f, notas.get(String(f.stripe_invoice_id)) ?? null, deps.ambienteDaNota ?? null),
    })),
    pendente: { sincronizar: !!gravada?.sincronizar_pedido_em, erro: gravada?.ultimo_erro ?? null },
  };
  if (comHistorico) {
    out.atacadoOrigem = vale?.origem ?? null;
    out.padraoCentavos = padrao.priceId ? padrao.centavos : null;
    const { data: hist, error: hErr } = await deps.db
      .from('revenda_atacado_registro')
      .select('preco_antes, preco_depois, feito_em, nota')
      .eq('revenda_id', revendaId)
      .order('feito_em', { ascending: false })
      .limit(10);
    erroDoBanco('ler o histórico do preço', hErr);
    out.historicoDoPreco = ((hist ?? []) as Array<Record<string, unknown>>).map((h) => ({
      antes: typeof h.preco_antes === 'number' ? h.preco_antes : null,
      depois: typeof h.preco_depois === 'number' ? h.preco_depois : null,
      em: String(h.feito_em),
      nota: (h.nota as string | null) ?? null,
    }));
  }
  return out;
}

/**
 * O PDF da nota de uma fatura, por um link curto. A fatura tem de ser da
 * Revenda pedida (alvoDaAcao já decidiu quem é a Revenda) e a nota, do
 * ambiente da nota. Outra Revenda, fatura inexistente e nota sem PDF dão a
 * mesma resposta.
 */
export async function notaPdf(deps: DepsDaCobranca, revendaId: string, fatura: unknown): Promise<{ url: string }> {
  const semNota = new RecusaDaCobranca(404, 'sem_nota', 'Esta fatura ainda não tem o PDF da nota.');
  if (typeof fatura !== 'string' || !/^in_[A-Za-z0-9]+$/.test(fatura)) throw new RecusaDaCobranca(400, 'pedido', 'Fatura inválida.');
  if (!deps.linkDoArquivo) throw semNota;
  const { data: f, error } = await deps.db
    .from('revenda_faturas').select('stripe_invoice_id').eq('stripe_invoice_id', fatura).eq('revenda_id', revendaId).maybeSingle();
  erroDoBanco('ler a fatura', error);
  if (!f) throw semNota;
  let q = deps.db.from('notas_fiscais').select('pdf_path, ambiente, status').eq('revenda_fatura_id', fatura).eq('revenda_id', revendaId);
  if (deps.ambienteDaNota) q = q.eq('ambiente', deps.ambienteDaNota);
  const { data: notas, error: nErr } = await q;
  erroDoBanco('ler a nota', nErr);
  const n = ((notas ?? []) as Array<{ pdf_path: string | null; status: string }>).find((x) => x.pdf_path && ['emitida', 'cancelada', 'cancelar_manual'].includes(x.status));
  if (!n?.pdf_path) throw semNota;
  return { url: await deps.linkDoArquivo(n.pdf_path, 120) };
}

// ------------------------------------------- preparar o Stripe (script de teste)

/**
 * Garante os produtos e o preço da marca na conta do Stripe e devolve os ids.
 * Idempotente: procura pelo metadata convoflow_kind antes de criar.
 */
export async function garantirProdutos(stripe: StripeLike): Promise<{ precoMarca: string; produtoMarca: string; produtoConta: string; criados: string[] }> {
  const criados: string[] = [];
  const achar = async (kind: string) => {
    let depois: string | undefined;
    for (let pagina = 0; pagina < 10; pagina++) {
      const lote = await stripe.products.list({ limit: 100, active: true, ...(depois ? { starting_after: depois } : {}) });
      const dados = (lote?.data ?? []) as Array<{ id: string; metadata?: Record<string, unknown> }>;
      const achado = dados.find((p) => p?.metadata?.convoflow_kind === kind);
      if (achado) return achado.id;
      if (!lote?.has_more || dados.length === 0) return null;
      depois = dados[dados.length - 1]?.id;
    }
    return null;
  };
  let produtoMarca = await achar(KIND_MARCA);
  if (!produtoMarca) {
    produtoMarca = (await stripe.products.create({
      name: PRODUTO_MARCA_NOME,
      description: 'Uso da marca própria da Revenda (WhiteLabel), por mês.',
      metadata: { convoflow_kind: KIND_MARCA },
    })).id as string;
    criados.push('produto da marca');
  }
  let produtoConta = await achar(KIND_CONTA);
  if (!produtoConta) {
    produtoConta = (await stripe.products.create({
      name: PRODUTO_CONTA_NOME,
      description: 'Conta de cliente ativa de uma Revenda, por mês. Preço definido por Revenda.',
      unit_label: 'Conta',
      metadata: { convoflow_kind: KIND_CONTA },
    })).id as string;
    criados.push('produto Conta de cliente');
  }
  const precos = await stripe.prices.list({ product: produtoMarca, active: true, limit: 100 });
  let precoMarca = ((precos?.data ?? []) as PriceLike[]).find(
    (p) => p.unit_amount === MARCA_CENTAVOS && p.currency === 'brl' && p.recurring?.interval === 'month' && p.metadata?.convoflow_kind === KIND_MARCA,
  )?.id ?? null;
  if (!precoMarca) {
    precoMarca = (await stripe.prices.create({
      product: produtoMarca,
      currency: 'brl',
      unit_amount: MARCA_CENTAVOS,
      recurring: { interval: 'month' },
      nickname: 'Marca da Revenda · R$ 299',
      metadata: { convoflow_kind: KIND_MARCA },
    })).id as string;
    criados.push('preço da marca');
  }
  return { precoMarca: precoMarca as string, produtoMarca, produtoConta, criados };
}
