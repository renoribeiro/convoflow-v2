/**
 * Os modelos de IA que o administrador pode escolher (Admin › Ajustes de IA) e
 * quanto cada um custa. Todos passam pelo Vercel AI Gateway: trocar de modelo
 * é um clique na tela, sem mexer em código.
 *
 * A MESMA lista está nos CHECK de agentes_ia_plataforma (migração
 * 20261209000002): fase2Sql.test.ts confere. Modelo novo entra nos dois.
 *
 * Preços em dólar por milhão de tokens, da lista do Vercel AI Gateway em
 * 2026-12-09 (o Gateway não cobra nada a mais). O gasto gravado é estimado por
 * eles e pela cotação que o administrador deixou na tela.
 *
 * Arquivo puro, sem import de nada: as edge functions leem este mesmo arquivo.
 */

export type UsoDoModelo = 'conversa' | 'apoio';

export interface ModeloDeIA {
  id: string;
  nome: string;
  fornecedor: 'Gemini' | 'Claude';
  uso: UsoDoModelo;
  /** Dólares por 1 milhão de tokens lidos. */
  entrada: number;
  /** Dólares por 1 milhão de tokens escritos. */
  saida: number;
  resumo: string;
}

export const MODELOS: readonly ModeloDeIA[] = [
  { id: 'google/gemini-3.8-flash', nome: 'Gemini 3.8 Flash', fornecedor: 'Gemini', uso: 'conversa', entrada: 0.75, saida: 3.75, resumo: 'Mais barato.' },
  { id: 'anthropic/claude-sonnet-5.5', nome: 'Claude Sonnet 5.5', fornecedor: 'Claude', uso: 'conversa', entrada: 2, saida: 10, resumo: 'Mais caro.' },
  { id: 'google/gemini-3.5-flash-lite', nome: 'Gemini 3.5 Flash Lite', fornecedor: 'Gemini', uso: 'apoio', entrada: 0.3, saida: 2.5, resumo: 'Mais caro.' },
  { id: 'anthropic/claude-haiku-5.5', nome: 'Claude Haiku 5.5', fornecedor: 'Claude', uso: 'apoio', entrada: 0.1, saida: 0.5, resumo: 'Mais barato.' },
];

export const MODELO_PADRAO_DA_CONVERSA = 'google/gemini-3.8-flash';
export const MODELO_PADRAO_DE_APOIO = 'google/gemini-3.5-flash-lite';

/**
 * A IA da busca por trechos (o agente que sabe mais de 30 páginas). Uma só, fora
 * da lista que o administrador escolhe: trocar exige refazer todos os vetores,
 * e o tamanho deles está no banco (agentes_ia_trechos.vetor).
 */
export const MODELO_DA_BUSCA = 'google/gemini-embedding-001';
export const TAMANHO_DO_VETOR = 768;
/** Dólares por 1 milhão de tokens. */
const PRECO_DA_BUSCA = 0.15;
export const custoDaBusca = (tokens: number): number =>
  (Number.isFinite(tokens) && tokens > 0 ? tokens * PRECO_DA_BUSCA : 0) / 1_000_000;

export const modelosPara = (uso: UsoDoModelo): ModeloDeIA[] => MODELOS.filter((m) => m.uso === uso);
export const modeloPorId = (id: string): ModeloDeIA | undefined => MODELOS.find((m) => m.id === id);

/** Quanto uma chamada custou, em dólares. Modelo fora da lista: o preço mais caro da lista, para o limite nunca ser furado por baixo. */
export function custoEmDolar(modelo: string, tokensEntrada: number, tokensSaida: number): number {
  const m = modeloPorId(modelo);
  const entrada = m?.entrada ?? Math.max(...MODELOS.map((x) => x.entrada));
  const saida = m?.saida ?? Math.max(...MODELOS.map((x) => x.saida));
  const n = (x: number) => (Number.isFinite(x) && x > 0 ? x : 0);
  return (n(tokensEntrada) * entrada + n(tokensSaida) * saida) / 1_000_000;
}
