// =============================================================================
// agentes-ia-revenda — os Agentes de IA das Contas de uma Revenda
// =============================================================================
// A Conta de cliente da Revenda não paga assinatura: quem paga é a Revenda. O
// complemento vira UM item na assinatura da Revenda, com a quantidade de Contas
// que o têm, e o gasto repassado entra na fatura da Revenda (lancarUsos, em
// _shared/agentes-ia-addon.ts, já sabe fazer isso).
//
//   - Ligar numa Conta: o item sobe de um, proporcional aos dias que faltam.
//     Desligar: desce de um, sem crédito, e a Conta usa até o fim do mês pago.
//     Religar antes disso: sem cobrar o pedaço. Igual à Conta que paga.
//   - Conta suspensa, reativada ou apagada: a sincronia da Revenda acerta a
//     quantidade SEM proporcional, como faz com "Conta de cliente".
//   - Preço: o item fica no preço com que nasceu. Só quando nenhuma Conta da
//     Revenda usa mais é que ele sai, e o próximo nasce no preço do dia.
//
// Quais Contas têm o complemento: agentes_ia_contas.cobrado. Stripe e banco por
// parâmetro: o Vitest testa (src/lib/revenda/agentesIa.test.ts).
// =============================================================================

import { fimDoPeriodo, productIdOf, type ItemLike, type SubscriptionLike } from './api-addon.ts';
import {
  AgentesIaError,
  MSG_ASSINATURA_SUMIU,
  MSG_CANCELANDO,
  MSG_PAGAMENTO_PENDENTE,
  MSG_SEM_PRECO,
  type StripeLike,
} from './agentes-ia-addon.ts';

export const MSG_REVENDA_SEM_ASSINATURA = 'A Revenda desta Conta não tem uma assinatura ativa.';
export const MSG_CONTA_SUSPENSA = 'A Revenda suspendeu esta Conta. Reative antes de ligar os Agentes de IA.';
export const MSG_OUTRA_REVENDA = 'A assinatura gravada é de outra Revenda no Stripe. Nada foi alterado.';
/** Quem é cliente de uma Revenda não contrata nada com o ConvoFlow. */
export const MSG_FALE_COM_A_REVENDA = 'Fale com quem fornece o sistema para você para contratar os Agentes de IA.';

type Sub = SubscriptionLike & { cancel_at_period_end?: boolean | null };

const naoExiste = (e: unknown) => (e as { code?: string })?.code === 'resource_missing';
const doProduto = (sub: Sub | null | undefined, produto: string): ItemLike[] =>
  (sub?.items?.data ?? []).filter((i) => typeof i?.id === 'string' && i.id && productIdOf(i.price) === produto);

/** Quantas Contas a assinatura cobra hoje pelos Agentes de IA. */
export function contasComAgentes(sub: Sub | null | undefined, produto: string): number {
  return doProduto(sub, produto).reduce((t, i) => t + (Number((i as { quantity?: number | null }).quantity) || 0), 0);
}

/** Deixa o item da assinatura com `contas` Contas. Repetir não muda nada. Devolve se mexeu. */
export async function acertarItem(
  stripe: StripeLike,
  assinatura: string,
  sub: Sub,
  e: { produto: string; preco: string | null; contas: number; proporcional: boolean },
): Promise<boolean> {
  const proration_behavior = e.proporcional ? 'create_prorations' : 'none';
  const [item, ...sobrando] = doProduto(sub, e.produto);
  // Dois itens do mesmo produto (dois cliques, mão no painel): fica um só.
  for (const i of sobrando) await stripe.subscriptionItems.del(i.id, { proration_behavior: 'none' });
  if (e.contas <= 0) {
    if (item) await stripe.subscriptionItems.del(item.id, { proration_behavior: 'none' });
    return !!item || sobrando.length > 0;
  }
  if (!item) {
    if (!e.preco) throw new AgentesIaError(MSG_SEM_PRECO, 409);
    await stripe.subscriptionItems.create({ subscription: assinatura, price: e.preco, quantity: e.contas, proration_behavior });
    return true;
  }
  if ((item as { quantity?: number | null }).quantity === e.contas) return sobrando.length > 0;
  await stripe.subscriptionItems.update(item.id, { quantity: e.contas, proration_behavior });
  return true;
}

export interface ContaDaRevenda {
  id: string;
  kind: string | null;
  revenda_id: string;
  suspensa: boolean;
  cobrado: boolean;
  ate: string | null;
  /** revenda_assinaturas */
  assinatura: string | null;
  situacao: string | null;
}

export interface RevendaDeps {
  stripe: StripeLike;
  produtoId: string | null;
  precoId: string | null;
  /** Quantas OUTRAS Contas ativas da Revenda têm o complemento. */
  outrasContas(revendaId: string, contaId: string): Promise<number>;
  /** Grava em agentes_ia_contas e pede a sincronia da Revenda. Deve LANÇAR se o banco recusar. */
  saveConta(id: string, patch: { cobrado: boolean; ate?: string | null }): Promise<void>;
  now(): Date;
}

export async function mudarComplementoNaRevenda(deps: RevendaDeps, conta: ContaDaRevenda, ligar: unknown): Promise<{ cobrado: boolean; ate: string | null }> {
  if (typeof ligar !== 'boolean') throw new AgentesIaError('Diga se liga ou desliga (ligar: true ou false).', 400);
  if (conta.kind !== 'account') throw new AgentesIaError('Conta não encontrada.', 404);
  if (ligar && conta.suspensa) throw new AgentesIaError(MSG_CONTA_SUSPENSA, 409);
  if (!conta.assinatura) throw new AgentesIaError(MSG_REVENDA_SEM_ASSINATURA, 409);
  if (conta.situacao === 'past_due') throw new AgentesIaError(MSG_PAGAMENTO_PENDENTE, 409);
  if (!deps.produtoId || (ligar && !deps.precoId)) throw new AgentesIaError(MSG_SEM_PRECO, 409);
  const assinatura = conta.assinatura;
  const produto = deps.produtoId;

  const ler = async (): Promise<Sub> => {
    try {
      return await deps.stripe.subscriptions.retrieve(assinatura);
    } catch (e) {
      if (naoExiste(e)) throw new AgentesIaError(MSG_ASSINATURA_SUMIU, 409);
      throw e;
    }
  };
  const sub = await ler();
  if (sub?.metadata?.revenda_id !== conta.revenda_id) throw new AgentesIaError(MSG_OUTRA_REVENDA, 409);
  if (sub.status !== 'active') throw new AgentesIaError(sub.status === 'past_due' ? MSG_PAGAMENTO_PENDENTE : MSG_REVENDA_SEM_ASSINATURA, 409);
  if (ligar && sub.cancel_at_period_end) throw new AgentesIaError(MSG_CANCELANDO, 409);

  const contas = (await deps.outrasContas(conta.revenda_id, conta.id)) + (ligar && !conta.suspensa ? 1 : 0);
  const mesPago = !!conta.ate && Date.parse(conta.ate) > deps.now().getTime();
  await acertarItem(deps.stripe, assinatura, sub, {
    produto,
    preco: deps.precoId,
    contas,
    proporcional: ligar && !conta.cobrado && !mesPago,
  });

  const ate = ligar ? null : conta.cobrado ? fimDoPeriodo(sub) : conta.ate;
  await deps.saveConta(conta.id, { cobrado: ligar, ate });
  return { cobrado: ligar, ate };
}

/** A sincronia da Revenda (revenda-cobranca): a quantidade segue as Contas, sem proporcional. */
export async function sincronizarAgentesDaRevenda(
  stripe: StripeLike,
  assinatura: string,
  sub: Sub,
  e: { produtoId: string | null; precoId: string | null; contas: number },
): Promise<boolean> {
  if (!e.produtoId) return false;
  return await acertarItem(stripe, assinatura, sub, { produto: e.produtoId, preco: e.precoId, contas: e.contas, proporcional: false });
}
