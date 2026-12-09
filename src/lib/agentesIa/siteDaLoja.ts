/**
 * A leitura do site da Loja, como a tela mostra (aba "Site" do passo "O que
 * ele sabe"). Quem lê é a função agentes-ia-site; aqui só se traduz a linha de
 * agentes_ia_sites. Sem React: siteDaLoja.test.ts cobre.
 */
import { PAGINAS_DO_SITE } from './limites';

/** Sem notícia da leitura por este tempo: ela morreu no meio (o banco usa o mesmo). */
const PAROU_EM_MS = 5 * 60_000;

export interface LinhaDoSite {
  endereco: string;
  estado: string;
  paginas_lidas: number;
  limite_paginas: number;
  aviso: string | null;
  terminado_em: string | null;
  updated_at: string;
}

export interface SituacaoDoSite {
  lendo: boolean;
  /** "12 de 50 páginas lidas" */
  contador: string;
  /** 0 a 100, para a barra. */
  porcentagem: number;
  aviso: string | null;
  /** O aviso é um erro: nada novo entrou. */
  falhou: boolean;
}

export function estaLendo(linha: Pick<LinhaDoSite, 'estado' | 'updated_at'> | null | undefined, agora: number): boolean {
  return linha?.estado === 'lendo' && agora - Date.parse(linha.updated_at) < PAROU_EM_MS;
}

export function situacaoDoSite(linha: LinhaDoSite | null | undefined, agora: number): SituacaoDoSite {
  const limite = linha?.limite_paginas ?? PAGINAS_DO_SITE;
  const lidas = linha?.paginas_lidas ?? 0;
  const lendo = estaLendo(linha, agora);
  const parou = linha?.estado === 'lendo' && !lendo;
  return {
    lendo,
    contador: `${lidas} de ${limite} páginas lidas`,
    porcentagem: Math.min(100, Math.round((lidas / limite) * 100)),
    aviso: parou ? 'A leitura parou no meio. Leia de novo.' : lendo ? null : (linha?.aviso ?? null),
    falhou: parou || linha?.estado === 'falhou',
  };
}

/** "1 página", "12 páginas". */
export const quantasPaginas = (n: number): string => (n === 1 ? '1 página' : `${n} páginas`);
