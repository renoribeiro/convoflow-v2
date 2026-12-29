/**
 * O link de um texto legal para o outro (Termos ⇄ Política), desde 2026-12-27.
 *
 * Quem lê uma versão escolhida no endereço (?versao=aaaa-mm-dd) e clica no
 * outro texto cai na MESMA versão dele. Sem versão escolhida, o link abre a
 * versão em vigor (o endereço sem ?versao), como sempre foi. Versão que o outro
 * texto não tem cai na em vigor.
 *
 * Usado pelos textos a partir da terceira versão (2026-12-29), por
 * src/components/legal/LinkEntreTextos.tsx. Os textos já publicados não mudam.
 */
import { CAMINHO_DA_POLITICA, CAMINHO_DOS_TERMOS } from './avisoDosTermos';
import { VERSOES_DA_POLITICA, VERSOES_DOS_TERMOS } from './versions';

export type TextoLegal = 'termos' | 'politica';

export function caminhoEntreTextos(destino: TextoLegal, versaoEscolhida: string | null): string {
  const caminho = destino === 'termos' ? CAMINHO_DOS_TERMOS : CAMINHO_DA_POLITICA;
  const lista = destino === 'termos' ? VERSOES_DOS_TERMOS : VERSOES_DA_POLITICA;
  if (!versaoEscolhida || !lista.some((v) => v.versao === versaoEscolhida)) return caminho;
  return `${caminho}?versao=${versaoEscolhida}`;
}
