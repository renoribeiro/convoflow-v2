/**
 * Variação percentual de um cartão do Dashboard contra o período anterior.
 *
 * Sem nada no período anterior não há com o que comparar: devolve null e o
 * cartão diz "sem dados no período anterior". Antes devolvia 100 fixo sempre
 * que o anterior era zero (checkup C18).
 */
export function variacaoPct(atual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return ((atual - anterior) / anterior) * 100;
}
