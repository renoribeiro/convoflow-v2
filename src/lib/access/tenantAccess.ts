// =============================================================================
// tenantAccess — de qual linha vem o acesso de um tenant
// =============================================================================
// REGRA DE NEGÓCIO: só uma CONTA (kind='account') tem assinatura. Uma LOJA
// nunca tem assinatura própria — o acesso dela vem da Conta pai. Não existe
// bloqueio por Loja: se a Conta está liberada, todas as Lojas dela funcionam.
//
// ESTE ARQUIVO É UM ESPELHO. A fonte da verdade em produção é a função
// `public.conta_acesso(uuid)` (migração 20261106000001), que o navegador alcança
// por `public.tenant_access_state(uuid)`, e é ela que o servidor usa para barrar
// Conta sem acesso. Só ela consegue ler a linha da Conta pai — o RLS de `tenants`
// não deixa quem está dentro de uma Loja enxergar a Conta, e isso é de propósito.
//
// Este módulo existe por dois motivos:
//   1. Escreve a regra num lugar que o Vitest alcança, com as formas de linha
//      que existem em produção fixadas em teste.
//   2. É o caminho de DEGRADAÇÃO do `useTenantAccess`: se a RPC não responde
//      (função ainda não aplicada, rede caindo), o hook avalia a linha que já
//      tem em mãos em vez de trancar todo mundo. Com `parent = null` o
//      resultado é exatamente o comportamento anterior a esta mudança — ou
//      seja, a degradação nunca é pior do que era antes.
//
// Se mudar a regra aqui, mude na função SQL junto (e o boleto em
// boleto_trava_acesso). tenantAccessEspelho.test.ts e
// docs/teste_regra_de_acesso_espelho.sql rodam a mesma tabela de casos nos dois
// lados. Os dois textos são curtos de
// propósito para que a divergência salte aos olhos numa revisão.
//
// REVENDA (F5, migração 20261127000004). Conta de cliente de Revenda: a regra
// de cima E a Revenda não pode estar travando (atraso de mais de 7 dias,
// contado em Fortaleza; src/lib/revenda/tolerancia.ts). Ela só tranca o que
// estava liberado, nunca libera. O navegador não lê a linha da Revenda (só o
// Superadmin), então o hook não passa `revenda`: a degradação continua sendo a
// de antes. Quem passa é a tela do Superadmin e o Vitest.
//
// REVENDA (F6, migração 20261128000002). Conta de cliente de Revenda NÃO tem
// assinatura nem teste próprios: ela funciona enquanto a Revenda paga (a regra
// de cima) e não suspendeu a Conta (`revenda_suspensa_em`). O banco responde
// source 'revenda'; a tela trata como liberação manual ('manual'). Linha sem
// `revenda_id`: exatamente a regra de antes.
// =============================================================================

import { revendaBloqueia } from '../revenda/tolerancia';

/**
 * Status de assinatura do Stripe que LIBERAM a Conta.
 *
 *   active    pagando em dia
 *   trialing  no teste grátis
 *   past_due  o cartão falhou e o Stripe está tentando de novo (carência)
 *
 * canceled, unpaid e todo o resto trancam. É o mesmo `IN (...)` da função SQL
 * (migração 20260926000001) e a mesma lista de
 * supabase/functions/_shared/subscription-state.ts —
 * `subscriptionStatusParity.test.ts` falha se os três divergirem.
 */
export const SUBSCRIPTION_UNLOCKING_STATUSES = ['active', 'trialing', 'past_due'] as const;

/** A assinatura, sozinha, libera a Conta? */
export function subscriptionUnlocks(status: string | null | undefined): boolean {
  return (SUBSCRIPTION_UNLOCKING_STATUSES as readonly string[]).includes(status ?? '');
}

/** De onde vem o acesso. Mesma união do `useTenantAccess`. */
export type AccessSource = 'bypass' | 'paid' | 'manual' | 'locked';

/**
 * As colunas de `tenants` que decidem acesso. A quinta, `subscription_id`,
 * só conta junto com os boletos (ver `boletoTravaAcesso`).
 */
export interface AccessRow {
  /** Só para o boleto: de qual assinatura são os boletos que trancam. */
  subscription_id?: string | null;
  kind?: string | null;
  parent_tenant_id?: string | null;
  subscription_status?: string | null;
  manual_access_granted?: boolean | null;
  /** F6: a Conta é cliente de uma Revenda (só na linha da Conta). */
  revenda_id?: string | null;
  /** F6: quando a Revenda suspendeu a Conta (nulo = não suspensa). */
  revenda_suspensa_em?: string | null;
}

/** O pagamento da Revenda da Conta (só as duas colunas que decidem). */
export interface PagamentoDaRevenda {
  pagamento_situacao?: string | null;
  em_atraso_desde?: string | null;
}

/**
 * Um boleto como `public.boleto_trava_acesso` o lê (migração 20261215000001).
 * O navegador não lê a tabela `boletos`: quem tem a lista (a função
 * `cobranca-boleto`, ação `estado`) passa os boletos para cá.
 */
export interface BoletoDaTrava {
  situacao: 'aberto' | 'pago' | 'anulado' | string;
  primeira: boolean;
  stripe_subscription_id: string | null;
  /** ISO; coluna gerada: 0h de Brasília do 4º dia depois do vencimento. */
  bloqueia_em: string | null;
}

/**
 * O boleto tranca a Conta? Espelho de `public.boleto_trava_acesso(uuid)`:
 * renovação (nunca o primeiro boleto) em aberto, da assinatura atual (ou com a
 * Conta sem assinatura gravada, o `coalesce(..., true)` do SQL), cuja hora do
 * bloqueio já chegou. Basta um: o acesso só volta com TODOS pagos.
 */
export function boletoTravaAcesso(
  assinaturaDaConta: string | null | undefined,
  boletos: readonly BoletoDaTrava[] | null | undefined,
  agora: Date = new Date(),
): boolean {
  return (boletos ?? []).some((b) => {
    if (b.situacao !== 'aberto' || b.primeira) return false;
    const daAssinaturaAtual = !assinaturaDaConta || !b.stripe_subscription_id || assinaturaDaConta === b.stripe_subscription_id;
    if (!daAssinaturaAtual) return false;
    if (!b.bloqueia_em) return false;
    return new Date(b.bloqueia_em).getTime() <= agora.getTime();
  });
}

export interface AccessDecision {
  unlocked: boolean;
  /** `bypass` nunca sai daqui: ele é decidido por cargo, antes de olhar linha. */
  source: Exclude<AccessSource, 'bypass'>;
}

/**
 * Qual linha responde pela cobrança de `row`.
 *
 *   Loja COM pai            → a Conta pai (`parent`).
 *   Conta, ou Loja SEM pai  → ela mesma.
 *
 * O segundo caso não é detalhe. Até 2026-08-20 existiam duas Lojas órfãs em
 * produção, com a liberação manual na própria linha, e tratar a subida como um
 * join obrigatório trancava as duas. Elas foram removidas
 * (`docs/remover_lojas_orfas.sql`) e hoje não há nenhuma — a regra fica de pé
 * assim mesmo: nada no schema impede uma Loja com `parent_tenant_id` nulo, e um
 * join obrigatório trancaria a próxima que aparecer.
 *
 * `parent` nulo com uma Loja que TEM pai significa "não consegui carregar a
 * Conta" — cai na própria linha em vez de trancar.
 */
export function billingRowFor<T extends AccessRow>(
  row: T | null | undefined,
  parent: T | null | undefined,
): T | null {
  if (!row) return null;
  if (row.kind === 'store' && row.parent_tenant_id) return parent ?? row;
  return row;
}

/**
 * Decide o acesso. Assinatura ganha de liberação manual — mesma ordem de
 * sempre. `source` continua 'paid' para os três status que liberam (é o que a
 * função SQL devolve); quem precisa distinguir teste de pago lê o
 * `subscription_status` da linha.
 */
export function resolveTenantAccess(
  row: AccessRow | null | undefined,
  parent: AccessRow | null | undefined,
  /** Os boletos da Conta de cobrança. Sem a lista, o boleto não tranca (degradação). */
  boletos: readonly BoletoDaTrava[] = [],
  agora: Date = new Date(),
  /** O pagamento da Revenda da Conta, quando ela é cliente de uma. */
  revenda: PagamentoDaRevenda | null = null,
): AccessDecision {
  const cobranca = billingRowFor(row, parent);
  if (cobranca?.revenda_id) {
    // Conta de cliente de Revenda (F6): a Revenda decide, não a assinatura.
    if (cobranca.revenda_suspensa_em) return { unlocked: false, source: 'locked' };
    if (revenda && revendaBloqueia(revenda.pagamento_situacao, revenda.em_atraso_desde, agora)) {
      return { unlocked: false, source: 'locked' };
    }
    return { unlocked: true, source: 'manual' };
  }
  const propria = acessoProprio(cobranca, boletos, agora);
  if (!propria.unlocked) return propria;
  if (revenda && revendaBloqueia(revenda.pagamento_situacao, revenda.em_atraso_desde, agora)) {
    return { unlocked: false, source: 'locked' };
  }
  return propria;
}

/** A regra de antes da F5, só a linha de cobrança (conta_acesso_propria). */
function acessoProprio(
  cobranca: AccessRow | null,
  boletos: readonly BoletoDaTrava[],
  agora: Date,
): AccessDecision {
  if (!cobranca) return { unlocked: false, source: 'locked' };
  // Mesma ordem do SQL: assinatura que libera E nenhum boleto vencido além do
  // prazo; senão a liberação manual ainda vale (ela ganha do boleto).
  if (subscriptionUnlocks(cobranca.subscription_status) && !boletoTravaAcesso(cobranca.subscription_id, boletos, agora)) {
    return { unlocked: true, source: 'paid' };
  }
  if (cobranca.manual_access_granted === true) return { unlocked: true, source: 'manual' };

  return { unlocked: false, source: 'locked' };
}

/**
 * Normaliza o que a RPC devolveu para a união do front. Texto inesperado vindo
 * do banco não vira acesso: sem `unlocked`, é sempre `locked`.
 */
export function normalizeAccessDecision(raw: {
  unlocked?: unknown;
  source?: unknown;
}): AccessDecision {
  if (raw?.unlocked !== true) return { unlocked: false, source: 'locked' };
  return { unlocked: true, source: raw.source === 'paid' ? 'paid' : 'manual' };
}
