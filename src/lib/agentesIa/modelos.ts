/**
 * Os modelos de IA que o administrador pode escolher (Admin › Ajustes de IA) e
 * quanto cada um custa. Todos passam pelo Vercel AI Gateway: trocar de modelo
 * é um clique na tela, sem mexer em código.
 *
 * A MESMA lista está nos CHECK de agentes_ia_plataforma (migração
 * 20261209000002): fase2Sql.test.ts confere. Modelo novo entra nos dois.
 *
 * Preços em dólar por milhão de tokens, da lista pública de modelos do Vercel
 * AI Gateway (conferida em 2026-12-27).
 *
 * O GASTO GRAVADO (desde 2026-12-27) é o que foi gasto de verdade:
 *   1. o custo que o Gateway devolve em cada resposta (custoDaResposta);
 *   2. sem ele, o preço do modelo que RESPONDEU, nunca o do pedido: as regras do
 *      Vercel trocam o modelo pedido por outro (ROTA_NO_GATEWAY);
 *   3. modelo que respondeu desconhecido: o preço mais caro que conhecemos.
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
}

export const MODELOS: readonly ModeloDeIA[] = [
  { id: 'google/gemini-3.8-flash', nome: 'Gemini 3.8 Flash', fornecedor: 'Gemini', uso: 'conversa', entrada: 0.75, saida: 3.75, },
  { id: 'anthropic/claude-sonnet-5.5', nome: 'Claude Sonnet 5.5', fornecedor: 'Claude', uso: 'conversa', entrada: 2, saida: 10 },
  { id: 'google/gemini-3.5-flash-lite', nome: 'Gemini 3.5 Flash Lite', fornecedor: 'Gemini', uso: 'apoio', entrada: 0.3, saida: 2.5 },
  { id: 'anthropic/claude-haiku-5.5', nome: 'Claude Haiku 5.5', fornecedor: 'Claude', uso: 'apoio', entrada: 0.1, saida: 0.5 },
];

/**
 * As regras de modelo do time no Vercel AI Gateway (lidas em 2026-12-27): o
 * modelo pedido à esquerda é respondido pelo da direita. Por isso a tela não
 * compara preço entre as opções: hoje os dois Gemini respondem com o mesmo
 * modelo. Regra nova ou removida no Vercel: atualize aqui (é só o texto
 * da tela; o custo vem da resposta).
 */
export const ROTA_NO_GATEWAY: Readonly<Record<string, string>> = Object.freeze({
  'google/gemini-3.8-flash': 'google/gemini-2.5-flash-lite',
  'google/gemini-3.5-flash-lite': 'google/gemini-2.5-flash-lite',
});

/** Quem pode responder de verdade sem estar na lista que o administrador escolhe. */
const OUTROS_PRECOS: ReadonlyArray<{ id: string; nome: string; entrada: number; saida: number }> = [
  { id: 'google/gemini-2.5-flash-lite', nome: 'Gemini 2.5 Flash Lite', entrada: 0.1, saida: 0.4 },
  { id: 'google/gemini-2.5-flash', nome: 'Gemini 2.5 Flash', entrada: 0.3, saida: 2.5 },
];

const TODOS_OS_PRECOS = [...MODELOS, ...OUTROS_PRECOS];

/** O que a tela do administrador diz de cada opção: o modelo que responde hoje e o crédito que ela exige. */
export function comoRodaHoje(id: string): string {
  const m = modeloPorId(id);
  if (!m) return '';
  if (m.fornecedor === 'Claude') {
    return 'Precisa de crédito pago no Vercel. Sem ele o agente não responde e a conversa vai para a equipe.';
  }
  const rota = ROTA_NO_GATEWAY[id];
  const quem = rota ? TODOS_OS_PRECOS.find((x) => x.id === rota)?.nome ?? rota : null;
  return quem && rota !== id
    ? `Hoje responde com ${quem} (regra do Vercel). Funciona no crédito grátis.`
    : 'Funciona no crédito grátis.';
}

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

/**
 * Quanto uma chamada custou, em dólares, pelo preço do modelo que RESPONDEU.
 * Modelo desconhecido: o preço mais caro que conhecemos, para o limite nunca
 * ser furado por baixo.
 */
export function custoEmDolar(modelo: string | null | undefined, tokensEntrada: number, tokensSaida: number): number {
  const m = TODOS_OS_PRECOS.find((x) => x.id === modelo);
  const entrada = m?.entrada ?? Math.max(...TODOS_OS_PRECOS.map((x) => x.entrada));
  const saida = m?.saida ?? Math.max(...TODOS_OS_PRECOS.map((x) => x.saida));
  const n = (x: number) => (Number.isFinite(x) && x > 0 ? x : 0);
  return (n(tokensEntrada) * entrada + n(tokensSaida) * saida) / 1_000_000;
}

/** De onde veio o custo gravado: do Gateway, ou da tabela acima. */
export type FonteDoCusto = 'gateway' | 'tabela';

const dolares = (x: unknown): number | null => {
  const n = typeof x === 'string' && x.trim() !== '' ? Number(x) : x;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
};

/**
 * O custo de uma resposta. Primeiro o que o Gateway diz que custou (`cost`);
 * custo zero ou ausente (o crédito grátis pode vir zerado) usa o preço de
 * mercado que ele também devolve (`marketCost`), para o limite da Loja seguir
 * valendo; sem os dois, a tabela, pelo modelo que respondeu.
 */
export function custoDaResposta(
  doGateway: { cost?: unknown; marketCost?: unknown } | null | undefined,
  modeloQueRespondeu: string | null | undefined,
  tokensEntrada: number,
  tokensSaida: number,
): { custoUsd: number; fonte: FonteDoCusto } {
  const real = dolares(doGateway?.cost) ?? dolares(doGateway?.marketCost);
  if (real !== null) return { custoUsd: real, fonte: 'gateway' };
  return { custoUsd: custoEmDolar(modeloQueRespondeu, tokensEntrada, tokensSaida), fonte: 'tabela' };
}
