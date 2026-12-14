// =============================================================================
// agentes-ia-addon — a cobrança dos Agentes de IA (fase 5, 2026-12-09)
// =============================================================================
// O complemento segue o modelo da API (_shared/api-addon.ts), com UMA
// diferença: o preço não é fixo. O superadmin escreve o preço em Admin ›
// Ajustes de IA, e só aí o produto e o preço nascem no Stripe. Os ids moram em
// public.agentes_ia_plataforma (não são segredo), e não em secrets.
//
//   - O item da assinatura é reconhecido pelo PRODUTO. Preço novo vale para
//     quem liga a partir de agora; quem já tem continua com o antigo.
//   - Ligar no meio do mês: proporcional na próxima fatura. Desligar: sem
//     crédito, funciona até o fim do mês pago. Religar antes disso: sem nova
//     cobrança no mês. (planApiAddon, a mesma regra da API.)
//   - Não existe no teste grátis. Pagamento pendente: não liga nem desliga.
//
// O GASTO REPASSADO ("Uso do Agente de IA") é um item avulso (invoiceItem) na
// próxima fatura da assinatura, um por Loja e mês (public.agentes_ia_uso_mensal).
// Duas travas contra cobrar duas vezes: a chave de idempotência do Stripe e,
// antes de criar, a busca do item pelo metadata uso_id.
//
// Stripe e banco por parâmetro, sem import de Deno: o Vitest testa
// (src/lib/billing/agentesIaAddon.test.ts).
// =============================================================================

import {
  apiCharged,
  apiIdempotencyKey,
  CHARGING_STATUSES,
  planApiAddon,
  productIdOf,
  type Caller,
  type PriceLike,
  type StripeLike,
  type SubscriptionLike,
} from './api-addon.ts';
import { can, normalizeRole } from './capabilities.ts';
import { BoletoError, MSG_EM_ATRASO } from './boleto.ts';

export type { Caller, StripeLike };

export const PRODUTO_NOME = 'Agentes de IA';
export const PRODUTO_TIPO = 'agentes_ia_addon';
export const USO_NOME = 'Uso do Agente de IA';
export const USO_TIPO = 'agentes_ia_uso';

/** De R$ 1,00 a R$ 100.000,00: o mesmo teto do campo da tela. */
export const PRECO_MINIMO = 100;
export const PRECO_MAXIMO = 100_000_00;

export const MSG_SEM_PRECO = 'Defina o preço do complemento em Ajustes de IA antes de ligar numa Conta que paga.';
export const MSG_DESLIGADO = 'O complemento Agentes de IA ainda não está disponível.';
export const MSG_TESTE_GRATIS = 'Disponível depois do teste grátis.';
export const MSG_PAGAMENTO_PENDENTE = 'Há um pagamento pendente nesta Conta. Atualize o cartão antes de mexer nos Agentes de IA.';
export const MSG_SEM_ASSINATURA = 'Esta Conta não tem uma assinatura ativa.';
export const MSG_ASSINATURA_SUMIU = 'A assinatura desta Conta não foi encontrada no Stripe. Nada foi alterado.';
export const MSG_CANCELANDO = 'A assinatura desta Conta está com o cancelamento marcado. Reative antes de ligar os Agentes de IA.';

export class AgentesIaError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

const naoExiste = (e: unknown) => (e as { code?: string })?.code === 'resource_missing';

// -----------------------------------------------------------------------------
// O preço (só o superadmin)
// -----------------------------------------------------------------------------

export interface PlataformaStripe {
  stripe_produto_id: string | null;
  stripe_preco_id: string | null;
  stripe_produto_uso_id: string | null;
}

/** null = tirar o preço. undefined = não é um preço. */
export function precoValido(v: unknown): number | null | undefined {
  if (v === null) return null;
  return typeof v === 'number' && Number.isInteger(v) && v >= PRECO_MINIMO && v <= PRECO_MAXIMO ? v : undefined;
}

const precoServe = (p: PriceLike | null | undefined, produto: string, centavos: number): boolean =>
  !!p?.id &&
  productIdOf(p) === produto &&
  p.active !== false &&
  (p.currency ?? '').toLowerCase() === 'brl' &&
  p.recurring?.interval === 'month' &&
  (p.recurring?.interval_count ?? 1) === 1 &&
  p.unit_amount === centavos;

async function garantirProduto(stripe: StripeLike, guardado: string | null, tipo: string, nome: string, descricao: string): Promise<string> {
  if (guardado) {
    try {
      const p = await stripe.products.retrieve(guardado);
      if (p?.id && !p.deleted) {
        // Arquivado no painel: um preço novo num produto arquivado não vende.
        if (p.active === false) await stripe.products.update(p.id, { active: true });
        return p.id as string;
      }
    } catch (e) {
      if (!naoExiste(e)) throw e;
    }
  }
  let depois: string | undefined;
  for (let pagina = 0; pagina < 10; pagina++) {
    const lote = await stripe.products.list({ limit: 100, active: true, ...(depois ? { starting_after: depois } : {}) });
    const dados = (lote?.data ?? []) as Array<{ id: string; metadata?: Record<string, unknown> }>;
    const achado = dados.find((p) => p?.metadata?.convoflow_kind === tipo);
    if (achado) return achado.id;
    if (!lote?.has_more || dados.length === 0) break;
    depois = dados[dados.length - 1]?.id;
  }
  const p = await stripe.products.create({ name: nome, description: descricao, metadata: { convoflow_kind: tipo } });
  return p.id as string;
}

/**
 * Salva o preço do complemento: cria (ou acha) os produtos e o preço mensal em
 * reais e arquiva o preço anterior. Repetir o mesmo valor não cria nada.
 * null: arquiva o preço e ninguém mais liga; quem já tem continua.
 */
export async function salvarPrecoNoStripe(stripe: StripeLike, atual: PlataformaStripe, centavos: number | null): Promise<PlataformaStripe> {
  const arquivar = async (id: string | null) => {
    if (!id) return;
    try {
      await stripe.prices.update(id, { active: false });
    } catch (e) {
      if (!naoExiste(e)) throw e;
    }
  };
  if (centavos === null) {
    await arquivar(atual.stripe_preco_id);
    return { ...atual, stripe_preco_id: null };
  }

  const produto = await garantirProduto(stripe, atual.stripe_produto_id, PRODUTO_TIPO, PRODUTO_NOME, 'Atendimento com inteligência artificial nas conversas. Por Conta.');
  const uso = await garantirProduto(stripe, atual.stripe_produto_uso_id, USO_TIPO, USO_NOME, 'O gasto do mês com a inteligência artificial.');

  const lista = await stripe.prices.list({ product: produto, active: true, limit: 100 });
  let preco = ((lista?.data ?? []) as PriceLike[]).find((p) => precoServe(p, produto, centavos))?.id ?? null;
  if (!preco) {
    const novo = await stripe.prices.create({
      product: produto,
      currency: 'brl',
      unit_amount: centavos,
      recurring: { interval: 'month' },
      nickname: `${PRODUTO_NOME}, por mês`,
      metadata: { convoflow_kind: PRODUTO_TIPO },
    });
    preco = novo.id as string;
  }
  if (atual.stripe_preco_id && atual.stripe_preco_id !== preco) await arquivar(atual.stripe_preco_id);
  return { stripe_produto_id: produto, stripe_preco_id: preco, stripe_produto_uso_id: uso };
}

// -----------------------------------------------------------------------------
// Ligar e desligar numa Conta que paga
// -----------------------------------------------------------------------------

/**
 * De quem é a Conta que muda: o superadmin escolhe; o Gerente, só a própria e
 * só com a chave ligada. A recusa vem antes de qualquer pergunta sobre a Conta.
 */
export function contaDoPedido(caller: Caller, pedida: unknown, gerentePode: boolean): string {
  if (caller.status !== 'active') throw new AgentesIaError('Sua conta não está ativa.', 403);
  const cargo = normalizeRole(caller.role) ?? '';
  if (cargo === 'superadmin') {
    if (typeof pedida !== 'string' || !/^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(pedida)) {
      throw new AgentesIaError('Escolha a Conta.', 400);
    }
    return pedida;
  }
  if (!can(cargo, 'billing.view', caller.capabilities)) {
    throw new AgentesIaError('Só o Gerente da Conta contrata os Agentes de IA.', 403);
  }
  if (!gerentePode) throw new AgentesIaError(MSG_DESLIGADO, 503);
  if (!caller.tenant_id || (pedida !== undefined && pedida !== caller.tenant_id)) throw new AgentesIaError('Sem permissão.', 403);
  return caller.tenant_id;
}

export interface ContaDaIa {
  id: string;
  kind: string | null;
  subscription_id: string | null;
  subscription_status: string | null;
  /** agentes_ia_contas.ate */
  ate: string | null;
}

export interface ComplementoDeps {
  stripe: StripeLike;
  produtoId: string | null;
  precoId: string | null;
  loadConta(id: string): Promise<ContaDaIa | null>;
  /** Grava em agentes_ia_contas. Deve LANÇAR se o banco recusar. */
  saveConta(id: string, patch: { cobrado: boolean; ate?: string | null }): Promise<void>;
  now(): Date;
  log?: (msg: string, ctx?: Record<string, unknown>) => void;
  /** Boleto vencido e sem pagamento (public.boleto_em_atraso): não muda nada. */
  emAtraso?(contaId: string): Promise<boolean>;
}

/** Relê a assinatura no fim: o que fica gravado vem do Stripe, não do pedido. */
export async function mudarComplemento(deps: ComplementoDeps, contaId: string, ligar: unknown): Promise<{ cobrado: boolean; ate: string | null }> {
  if (typeof ligar !== 'boolean') throw new AgentesIaError('Diga se liga ou desliga (ligar: true ou false).', 400);
  const conta = await deps.loadConta(contaId);
  if (!conta || conta.kind !== 'account') throw new AgentesIaError('Conta não encontrada.', 404);
  if (conta.subscription_status === 'trialing') throw new AgentesIaError(MSG_TESTE_GRATIS, 409);
  if (conta.subscription_status === 'past_due') throw new AgentesIaError(MSG_PAGAMENTO_PENDENTE, 409);
  if (!conta.subscription_id || conta.subscription_status !== 'active') throw new AgentesIaError(MSG_SEM_ASSINATURA, 409);
  if (deps.emAtraso) {
    let atrasado: boolean;
    try {
      atrasado = await deps.emAtraso(conta.id);
    } catch (e) {
      throw new AgentesIaError(e instanceof BoletoError ? e.message : 'Não foi possível conferir os boletos da Conta.', 503);
    }
    if (atrasado) throw new AgentesIaError(MSG_EM_ATRASO, 409);
  }
  if (!deps.produtoId || (ligar && !deps.precoId)) throw new AgentesIaError(MSG_SEM_PRECO, 409);
  if (ligar) {
    let preco: (PriceLike & { active?: boolean | null }) | null = null;
    try {
      preco = await deps.stripe.prices.retrieve(deps.precoId);
    } catch (e) {
      if (!naoExiste(e)) throw e;
    }
    if (!preco?.id || preco.active === false || productIdOf(preco) !== deps.produtoId) throw new AgentesIaError(MSG_SEM_PRECO, 409);
  }

  const assinatura = conta.subscription_id;
  const ler = async (): Promise<SubscriptionLike & { cancel_at_period_end?: boolean | null }> => {
    try {
      return await deps.stripe.subscriptions.retrieve(assinatura);
    } catch (e) {
      if (naoExiste(e)) throw new AgentesIaError(MSG_ASSINATURA_SUMIU, 409);
      throw e;
    }
  };
  const sub = await ler();
  const dona = sub?.metadata?.tenant_id;
  if (typeof dona === 'string' && dona && dona !== conta.id) {
    throw new AgentesIaError('A assinatura gravada nesta Conta é de outra Conta no Stripe. Nada foi alterado.', 409);
  }
  if (sub?.status === 'trialing') throw new AgentesIaError(MSG_TESTE_GRATIS, 409);
  if (sub?.status !== 'active') throw new AgentesIaError(sub?.status === 'past_due' ? MSG_PAGAMENTO_PENDENTE : MSG_SEM_ASSINATURA, 409);
  if (ligar && sub.cancel_at_period_end) throw new AgentesIaError(MSG_CANCELANDO, 409);

  const agora = deps.now();
  const plano = planApiAddon(sub, deps.produtoId, deps.precoId, ligar, { api_addon_ate: conta.ate }, agora);
  const minuto = agora.toISOString().slice(0, 16);
  for (const op of plano.ops) {
    const idempotencyKey = `agentes-ia:${apiIdempotencyKey(conta.id, assinatura, op, minuto)}`;
    if (op.op === 'create') {
      await deps.stripe.subscriptionItems.create(
        { subscription: assinatura, price: op.price, quantity: 1, proration_behavior: op.proration },
        { idempotencyKey },
      );
    } else {
      await deps.stripe.subscriptionItems.del(op.itemId, { proration_behavior: op.proration }, { idempotencyKey });
    }
  }

  const relida = plano.ops.length ? await ler() : sub;
  const cobrado = apiCharged(relida, deps.produtoId) === true;
  await deps.saveConta(conta.id, { cobrado, ...(plano.ate !== undefined ? { ate: plano.ate } : {}) });
  deps.log?.('agentes-ia-complemento', { conta: conta.id, ligar, cobrado, ops: plano.ops.map((o) => o.op) });
  return { cobrado, ate: plano.ate !== undefined ? plano.ate : conta.ate };
}

// -----------------------------------------------------------------------------
// O gasto repassado na próxima fatura
// -----------------------------------------------------------------------------

/** Uma linha de public.agentes_ia_uso_pendentes(). */
export interface UsoPendente {
  id: string;
  conta_id: string;
  conta: string | null;
  loja: string;
  /** "2026-12-01" */
  mes: string;
  valor_centavos: number;
  tentativas: number;
  /** De quem é a assinatura: 'conta', ou 'revenda' quando quem paga é a Revenda. */
  dono: string;
  dono_id: string | null;
  assinatura: string | null;
}

export interface UsoPatch {
  estado?: 'lancada' | 'nao_cobrada';
  motivo?: string | null;
  stripe_invoice_item_id?: string;
  tentativas?: number;
  ultimo_erro?: string | null;
}

export interface UsoDeps {
  stripe: StripeLike;
  produtoUsoId: string | null;
  pendentes(): Promise<UsoPendente[]>;
  /** Só muda linha que ainda está a_lancar. Deve LANÇAR se o banco recusar. */
  atualizar(id: string, patch: UsoPatch): Promise<void>;
  log?: (nivel: 'info' | 'error', msg: string, ctx?: Record<string, unknown>) => void;
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** "Uso do Agente de IA. Loja Centro, novembro de 2026". Da Revenda, com a Conta. */
export function descricaoDoUso(u: Pick<UsoPendente, 'loja' | 'mes' | 'dono' | 'conta'>): string {
  const [ano, mes] = u.mes.split('-').map(Number);
  const onde = u.dono === 'revenda' && u.conta ? `${u.conta}, ${u.loja}` : u.loja;
  return `${USO_NOME}. ${onde}, ${MESES[(mes ?? 1) - 1]} de ${ano}`.slice(0, 500);
}

/** O mês em Brasília (UTC menos 3), em segundos: primeiro e último instante. */
export function periodoDoUso(mes: string): { start: number; end: number } {
  const [ano = 1970, m = 1] = mes.split('-').map(Number);
  return { start: Date.UTC(ano, m - 1, 1, 3) / 1000, end: Date.UTC(ano, m, 1, 3) / 1000 - 1 };
}

async function itemJaLancado(stripe: StripeLike, customer: string, usoId: string): Promise<string | null> {
  let depois: string | undefined;
  for (let pagina = 0; pagina < 20; pagina++) {
    const lote = await stripe.invoiceItems.list({ customer, limit: 100, ...(depois ? { starting_after: depois } : {}) });
    const dados = (lote?.data ?? []) as Array<{ id: string; metadata?: Record<string, unknown> }>;
    const achado = dados.find((i) => i?.metadata?.uso_id === usoId);
    if (achado) return achado.id;
    if (!lote?.has_more || dados.length === 0) return null;
    depois = dados[dados.length - 1]?.id;
  }
  return null;
}

const idDe = (v: unknown): string | null =>
  typeof v === 'string' ? v || null : v && typeof v === 'object' && typeof (v as { id?: unknown }).id === 'string' ? (v as { id: string }).id : null;

/** Põe cada uso pendente na próxima fatura. Um que falha não segura os outros; fica para amanhã. */
export async function lancarUsos(deps: UsoDeps): Promise<{ lancados: number; nao_cobrados: number; esperando: number; erros: number }> {
  const r = { lancados: 0, nao_cobrados: 0, esperando: 0, erros: 0 };
  for (const u of await deps.pendentes()) {
    const naoCobrar = async (motivo: string) => {
      await deps.atualizar(u.id, { estado: 'nao_cobrada', motivo, ultimo_erro: null });
      r.nao_cobrados++;
    };
    const esperar = async (porque: string) => {
      await deps.atualizar(u.id, { tentativas: u.tentativas + 1, ultimo_erro: porque });
      r.esperando++;
    };
    try {
      if (!u.assinatura || !u.dono_id) {
        await naoCobrar('sem_assinatura');
        continue;
      }
      let sub: (SubscriptionLike & { customer?: unknown; cancel_at_period_end?: boolean | null }) | null = null;
      try {
        sub = await deps.stripe.subscriptions.retrieve(u.assinatura);
      } catch (e) {
        if (!naoExiste(e)) throw e;
      }
      const customer = idDe(sub?.customer);
      if (!sub || !customer || !CHARGING_STATUSES.includes(sub.status ?? '')) {
        await naoCobrar('sem_assinatura');
        continue;
      }
      const dona = sub.metadata?.[u.dono === 'revenda' ? 'revenda_id' : 'tenant_id'];
      if (typeof dona === 'string' && dona && dona !== u.dono_id) throw new Error('a assinatura gravada é de outro dono no Stripe');
      if (sub.cancel_at_period_end) {
        // Não haverá próxima fatura, a não ser que reativem. Se terminar, vira sem_assinatura.
        await esperar('a assinatura está com o cancelamento marcado');
        continue;
      }
      if (!deps.produtoUsoId) {
        await esperar('o produto da linha de uso ainda não existe no Stripe: salve o preço em Ajustes de IA');
        continue;
      }
      let item = await itemJaLancado(deps.stripe, customer, u.id);
      if (!item) {
        const novo = await deps.stripe.invoiceItems.create(
          {
            customer,
            subscription: u.assinatura,
            price_data: { currency: 'brl', product: deps.produtoUsoId, unit_amount: u.valor_centavos },
            quantity: 1,
            discountable: false,
            description: descricaoDoUso(u),
            period: periodoDoUso(u.mes),
            metadata: { convoflow_kind: USO_TIPO, uso_id: u.id, conta_id: u.conta_id },
          },
          { idempotencyKey: `agentes-ia-uso:${u.id}` },
        );
        item = novo.id as string;
      }
      await deps.atualizar(u.id, { estado: 'lancada', motivo: null, stripe_invoice_item_id: item, tentativas: u.tentativas + 1, ultimo_erro: null });
      r.lancados++;
    } catch (e) {
      r.erros++;
      const erro = e instanceof Error ? e.message : String(e);
      deps.log?.('error', 'agentes-ia-uso: não lancei', { uso: u.id, erro });
      await deps.atualizar(u.id, { tentativas: u.tentativas + 1, ultimo_erro: erro.slice(0, 500) }).catch(() => undefined);
    }
  }
  deps.log?.('info', 'agentes-ia-uso', r);
  return r;
}

// -----------------------------------------------------------------------------
// O stripe-webhook
// -----------------------------------------------------------------------------

/** Os uso_id das linhas "Uso do Agente de IA" de uma fatura. */
export function usosDasLinhas(linhas: unknown): string[] {
  if (!Array.isArray(linhas)) return [];
  const ids = linhas
    .map((l) => (l as { metadata?: Record<string, unknown> | null })?.metadata)
    .filter((m) => m?.convoflow_kind === USO_TIPO && typeof m.uso_id === 'string' && /^[0-9a-f-]{36}$/i.test(m.uso_id))
    .map((m) => m?.uso_id as string);
  return [...new Set(ids)];
}

export interface WebhookDeps {
  /** agentes_ia_plataforma.stripe_produto_id. Deve LANÇAR se não conseguir ler. */
  produtoId(): Promise<string | null>;
  sincronizar(contaId: string, cobrado: boolean): Promise<void>;
  /** Todas as linhas da fatura, quando a lista que veio está cortada. */
  linhasDaFatura(invoiceId: string): Promise<unknown>;
  marcarPagos(ids: string[], invoiceId: string): Promise<number>;
}

/**
 * Depois dos dois trabalhos de sempre do webhook: a assinatura que acabou de
 * ser gravada na Conta tem o item? A fatura paga tem linha de uso? Repetir não
 * muda nada.
 */
export async function agentesIaNoWebhook(
  visto: { contaId?: string | null; assinatura?: unknown; fatura?: unknown },
  deps: WebhookDeps,
): Promise<{ cobrado?: boolean; pagos?: number }> {
  const r: { cobrado?: boolean; pagos?: number } = {};
  if (visto.contaId && visto.assinatura) {
    const cobrado = apiCharged(visto.assinatura as SubscriptionLike, await deps.produtoId());
    if (cobrado !== null) {
      await deps.sincronizar(visto.contaId, cobrado);
      r.cobrado = cobrado;
    }
  }
  const fatura = visto.fatura as { id?: unknown; status?: unknown; lines?: { data?: unknown; has_more?: unknown } } | null | undefined;
  if (fatura && fatura.status === 'paid' && typeof fatura.id === 'string') {
    const linhas = fatura.lines?.has_more === true ? await deps.linhasDaFatura(fatura.id) : fatura.lines?.data;
    const ids = usosDasLinhas(linhas);
    if (ids.length) r.pagos = await deps.marcarPagos(ids, fatura.id);
  }
  return r;
}
