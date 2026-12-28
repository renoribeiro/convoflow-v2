// =============================================================================
// A busca por trechos: o agente que sabe mais de 30 páginas lê só o que importa
// =============================================================================
// Até 30 páginas (LETRAS_PARA_BUSCAR) tudo vai para a IA, como sempre foi. Acima
// disso, o que a Loja ensinou é cortado em trechos, cada um vira um vetor (a IA
// de busca, pelo Gateway) e a pergunta do cliente acha os mais parecidos:
// public.agente_ia_buscar junta o sentido (vetor) e as palavras.
//
// Os trechos são feitos na primeira pergunta depois que o conteúdo muda, aqui
// mesmo. Se a IA de busca falhar, os trechos ficam só com as palavras e a busca
// segue: o vetor é feito na próxima. O gasto é gravado ANTES de usar o vetor.
//
// Puro: banco e IA chegam por `deps`. Os fios de verdade: busca-no-banco.ts.
// =============================================================================

import { TAMANHO_DO_VETOR, type FonteDoCusto } from '../agentes-ia.ts';
import type { MensagemDaConversa, ProvedorDeIA } from './chamar-ia.ts';

export const LETRAS_DO_TRECHO = 1500;
export const LETRAS_REPETIDAS = 200;
export const TRECHOS_POR_PERGUNTA = 8;
/** Trechos por chamada à IA de busca. */
const POR_CHAMADA = 20;
const CHAMADAS_JUNTAS = 4;
/** O cliente está esperando: passou disso, o resto dos trechos fica para a próxima pergunta. */
const TEMPO_PARA_PREPARAR_MS = 25_000;

export interface ItemParaPreparar {
  id: string;
  titulo: string | null;
  conteudo: string;
  versao: string;
  tem_trechos: boolean;
}

export interface TrechoAchado {
  item: string;
  ordem: number;
  texto: string;
}

export interface DependenciasDaBusca {
  provedor: ProvedorDeIA | null;
  /** Os itens que ainda não têm trechos com vetor. */
  aPreparar(limite: number): Promise<ItemParaPreparar[]>;
  gravar(item: string, versao: string, trechos: Array<{ texto: string; vetor: string | null }>): Promise<void>;
  buscar(texto: string, vetor: string | null, limite: number): Promise<TrechoAchado[]>;
  /** Grava tokens e custo. Lança se não gravar. */
  registrarGasto(tokens: number, custoUsd: number, fonte: FonteDoCusto): Promise<void>;
  agora?(): number;
}

/** Corta num fim de parágrafo, de frase ou de palavra, com um pouco do trecho anterior no começo do seguinte. */
export function dividirEmTrechos(texto: string, titulo?: string | null): string[] {
  const t = texto.trim();
  const nome = (titulo ?? '').trim();
  const saida: string[] = [];
  let i = 0;
  while (i < t.length) {
    let fim = Math.min(t.length, i + LETRAS_DO_TRECHO);
    if (fim < t.length) {
      const janela = t.slice(i, fim);
      const minimo = Math.floor(LETRAS_DO_TRECHO * 0.6);
      const corte = [janela.lastIndexOf('\n'), janela.lastIndexOf('. ') + 1, janela.lastIndexOf(' ')].find((p) => p >= minimo);
      if (corte) fim = i + corte;
      else if (ehMetadeDeEmoji(t, fim)) fim -= 1;
    }
    const parte = t.slice(i, fim).trim();
    if (parte) saida.push(nome ? `${nome}\n${parte}` : parte);
    if (fim >= t.length) break;
    // Volta um pouco, até o começo de uma palavra.
    let volta = Math.max(i + 1, fim - LETRAS_REPETIDAS);
    const espaco = t.indexOf(' ', volta);
    if (espaco > 0 && espaco < fim) volta = espaco + 1;
    i = ehMetadeDeEmoji(t, volta) ? volta + 1 : volta;
  }
  return saida;
}

const ehMetadeDeEmoji = (t: string, i: number): boolean => {
  const c = t.charCodeAt(i);
  return c >= 0xdc00 && c <= 0xdfff;
};

/** O que procurar: as últimas mensagens do cliente e a última do agente ("e de manhã?" sozinho não diz nada). */
export function textoDaBusca(conversa: MensagemDaConversa[]): string {
  const cliente = conversa.filter((m) => m.de === 'cliente').slice(-3).map((m) => m.texto.trim());
  const agente = conversa.filter((m) => m.de !== 'cliente').slice(-1).map((m) => m.texto.trim().slice(0, 300));
  return [...agente, ...cliente].filter(Boolean).join('\n').slice(-1000);
}

/** O vetor como o banco lê, ou null se a IA devolveu outra coisa. */
export function vetorParaOBanco(v: number[] | undefined): string | null {
  return v && v.length === TAMANHO_DO_VETOR && v.every((x) => Number.isFinite(x)) ? `[${v.join(',')}]` : null;
}

async function emGrupos<T>(lista: T[], tamanho: number, fazer: (x: T) => Promise<void>): Promise<void> {
  for (let i = 0; i < lista.length; i += tamanho) await Promise.all(lista.slice(i, i + tamanho).map(fazer));
}

/** O que o agente precisa saber para responder esta conversa. Lança se o banco falhar. */
export async function buscarNoQueSabe(conversa: MensagemDaConversa[], deps: DependenciasDaBusca): Promise<string> {
  const agora = deps.agora ?? Date.now;
  const limite = agora() + TEMPO_PARA_PREPARAR_MS;
  let iaFalhou = !deps.provedor?.embutir;

  /** Lança se a IA falhar ou se o gasto não gravar. */
  const embutir = async (textos: string[]): Promise<string[]> => {
    const r = await deps.provedor!.embutir!(textos);
    await deps.registrarGasto(r.tokensEntrada, r.custoUsd, r.custoFonte);
    return textos.map((_, k) => {
      const v = vetorParaOBanco(r.vetores[k]);
      if (!v) throw new Error('vetor fora do tamanho');
      return v;
    });
  };

  // 1. Prepara o que falta.
  const vistos = new Set<string>();
  while (agora() < limite) {
    const itens = (await deps.aPreparar(50)).filter((x) => !vistos.has(x.id));
    if (itens.length === 0) break;
    await emGrupos(itens, CHAMADAS_JUNTAS, async (item) => {
      vistos.add(item.id);
      if (agora() >= limite) return;
      const textos = dividirEmTrechos(item.conteudo, item.titulo);
      if (textos.length === 0) return;
      const vetores: Array<string | null> = new Array(textos.length).fill(null);
      if (!iaFalhou) {
        const lotes = Array.from({ length: Math.ceil(textos.length / POR_CHAMADA) }, (_, k) => k * POR_CHAMADA);
        await emGrupos(lotes, CHAMADAS_JUNTAS, async (de) => {
          if (iaFalhou) return;
          try {
            (await embutir(textos.slice(de, de + POR_CHAMADA))).forEach((v, k) => (vetores[de + k] = v));
          } catch {
            iaFalhou = true;
          }
        });
      }
      // Sem nenhum vetor e já com trechos: não há nada melhor para gravar.
      if (vetores.every((v) => v === null) && item.tem_trechos) return;
      // Um pedaço sem vetor deixaria o item pela metade para sempre: ou todos, ou nenhum.
      const todos = vetores.every((v) => v !== null);
      await deps.gravar(item.id, item.versao, textos.map((texto, k) => ({ texto, vetor: todos ? (vetores[k] ?? null) : null })));
    });
  }

  // 2. Procura.
  const pergunta = textoDaBusca(conversa);
  if (!pergunta) return '';
  let vetor: string | null = null;
  if (!iaFalhou) {
    try {
      vetor = (await embutir([pergunta]))[0] ?? null;
    } catch {
      vetor = null;
    }
  }
  const achados = await deps.buscar(pergunta, vetor, TRECHOS_POR_PERGUNTA);
  return achados.map((a) => a.texto).join('\n\n');
}
