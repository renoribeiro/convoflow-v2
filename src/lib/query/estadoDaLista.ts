/**
 * Em que estado está uma lista lida do servidor (checkup 2026-12, lote B).
 *
 * Toda tela segue a mesma ordem: carregando, erro, vazio, lista. O que importa:
 *
 * - **Dado que já está na tela não some.** Se uma releitura em segundo plano
 *   falha, o TanStack Query guarda os dados da última leitura boa e liga o
 *   `isError`: a lista continua, porque ela é verdadeira.
 * - **Erro sem dado nunca vira "nenhum item".** Sem uma leitura boa, o erro
 *   aparece (com "Tentar de novo"), em vez da lista vazia.
 * - **Consulta desligada** (sem Loja aberta, por exemplo) conta como vazia,
 *   como já era.
 *
 * Serve para o TanStack Query (`estadoDaLista(q)`) e para gancho feito à mão
 * (`estadoDaLista({ data: carregou ? lista : undefined, isError, isLoading })`).
 */

/**
 * A leitura falhou e não há dado de uma leitura boa anterior: a tela não tem o
 * que mostrar e deve dizer isso (nunca 0 nem "vazio"). Com dado anterior, a
 * releitura que falhou em segundo plano não apaga nada.
 */
export const falhouSemDado = (q: { isError: boolean; data: unknown }): boolean => q.isError && q.data === undefined;

export type EstadoDaLista = 'carregando' | 'erro' | 'vazio' | 'pronto';

export interface LeituraDaLista<T> {
  /** undefined enquanto não houve uma leitura boa. */
  data: T | undefined;
  isError: boolean;
  /** Primeira leitura em andamento (no TanStack Query: sem dado e buscando). */
  isLoading?: boolean;
}

const vazioPadrao = (dados: unknown): boolean => Array.isArray(dados) && dados.length === 0;

export function estadoDaLista<T>(
  leitura: LeituraDaLista<T>,
  ehVazio: (dados: T) => boolean = vazioPadrao,
): EstadoDaLista {
  if (leitura.data !== undefined) return ehVazio(leitura.data) ? 'vazio' : 'pronto';
  if (leitura.isError) return 'erro';
  if (leitura.isLoading) return 'carregando';
  return 'vazio';
}

/** Uma leitura do TanStack Query, só o que `erroDasLeituras` usa. */
export interface LeituraComRefetch {
  isError: boolean;
  data: unknown;
  isFetching: boolean;
  refetch: () => unknown;
}

/**
 * Para um bloco que junta várias leituras (um gráfico, um cartão): falhou se
 * ALGUMA leitura falhou sem dado, porque o bloco sem ela mostraria um número
 * errado. "Tentar de novo" lê de novo só as que falharam (lote D do checkup).
 */
export function erroDasLeituras(leituras: LeituraComRefetch[]) {
  return {
    falhou: leituras.some(falhouSemDado),
    tentarDeNovo: () => {
      leituras.forEach((q) => {
        if (q.isError) void q.refetch();
      });
    },
    tentando: leituras.some((q) => q.isError && q.isFetching),
  };
}
