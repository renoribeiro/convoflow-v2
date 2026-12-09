/**
 * Quanto cabe no que um Agente de IA sabe. UM lugar só:
 *   - a tela: o contador "12 de 200 páginas" do passo "O que ele sabe";
 *   - o servidor: a edge function agentes-ia-arquivos, pelo
 *     supabase/functions/_shared/agentes-ia.ts, que reexporta daqui;
 *   - o banco: o gatilho ab_agentes_ia_conhecimento_confere recusa acima de
 *     LIMITE_DE_LETRAS (migração 20261209000004). limitesSql.test.ts confere
 *     que os números da migração são os mesmos daqui.
 *
 * Até LETRAS_PARA_BUSCAR (30 páginas) a IA lê tudo. Acima disso ela recebe só
 * os trechos parecidos com a pergunta (public.agente_ia_usa_busca).
 *
 * Página aqui é página de TEXTO: 3.000 letras, mais ou menos uma página de
 * Word. Um PDF de 20 páginas com pouco texto conta menos; um com letra miúda
 * pode contar mais. Vale igual para texto, pergunta e resposta, arquivo e site.
 *
 * Arquivo puro, sem import de nada: o Deno das edge functions lê este mesmo
 * arquivo. Não acrescente import aqui.
 */

export const LETRAS_POR_PAGINA = 3000;
export const PAGINAS_POR_AGENTE = 200;
export const LIMITE_DE_LETRAS = LETRAS_POR_PAGINA * PAGINAS_POR_AGENTE;
/** Acima disto a IA lê só os trechos parecidos com a pergunta. */
export const PAGINAS_PARA_BUSCAR = 30;
export const LETRAS_PARA_BUSCAR = LETRAS_POR_PAGINA * PAGINAS_PARA_BUSCAR;
/** Quantas páginas do site o agente lê (agentes_ia_sites.limite_paginas). */
export const PAGINAS_DO_SITE = 50;

/** Tamanho máximo de um arquivo enviado (o depósito agentes-ia também recusa acima disso). */
export const TAMANHO_MAXIMO_DO_ARQUIVO = 10 * 1024 * 1024;
export const TAMANHO_MAXIMO_DO_ARQUIVO_TEXTO = '10 MB';

/** Páginas de texto de um tanto de letras (arredonda para cima; 0 letras = 0 páginas). */
export function paginasDe(letras: number): number {
  if (!Number.isFinite(letras) || letras <= 0) return 0;
  return Math.ceil(letras / LETRAS_POR_PAGINA);
}

/** Letras de um item do conhecimento: a pergunta (ou título) mais o conteúdo, como o banco conta. */
export function letrasDoItem(item: { titulo?: string | null; conteudo: string }): number {
  return (item.titulo ?? '').length + item.conteudo.length;
}

export interface UsoDoConhecimento {
  letras: number;
  paginasUsadas: number;
  paginasLivres: number;
  /** 0 a 100, para a barra. */
  porcentagem: number;
  cheio: boolean;
  /** "12 de 200 páginas usadas" */
  texto: string;
}

/** O contador do passo "O que ele sabe". */
export function usoDoConhecimento(letras: number): UsoDoConhecimento {
  const seguras = Math.max(0, Math.floor(Number.isFinite(letras) ? letras : 0));
  const paginasUsadas = Math.min(PAGINAS_POR_AGENTE, paginasDe(seguras));
  const porcentagem = Math.min(100, Math.round((seguras / LIMITE_DE_LETRAS) * 100));
  return {
    letras: seguras,
    paginasUsadas,
    paginasLivres: PAGINAS_POR_AGENTE - paginasUsadas,
    porcentagem,
    cheio: seguras >= LIMITE_DE_LETRAS,
    texto: `${paginasUsadas} de ${PAGINAS_POR_AGENTE} páginas usadas`,
  };
}

export type ResultadoDoLimite =
  | { cabe: true }
  | { cabe: false; mensagem: string };

/**
 * O que está chegando cabe no que já existe? `jaUsadas` são as letras dos
 * outros itens do agente (na edição, sem o item que está mudando).
 */
export function cabeNoAgente(jaUsadas: number, novas: number): ResultadoDoLimite {
  if (jaUsadas + novas <= LIMITE_DE_LETRAS) return { cabe: true };
  const paginasNovas = paginasDe(novas);
  const livres = Math.max(0, PAGINAS_POR_AGENTE - paginasDe(jaUsadas));
  const deTamanho = paginasNovas === 1 ? 'cerca de 1 página' : `cerca de ${paginasNovas} páginas`;
  const sobra = livres === 0
    ? 'O agente já está cheio.'
    : livres === 1
      ? 'Sobra 1 página.'
      : `Sobram ${livres} páginas.`;
  return {
    cabe: false,
    mensagem: `Isto tem ${deTamanho} de texto e não cabe: são ${PAGINAS_POR_AGENTE} páginas por agente. ${sobra} Apague algo que não serve mais ou resuma o texto.`,
  };
}
