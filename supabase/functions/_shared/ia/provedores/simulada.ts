// A IA de mentira, SÓ para os testes. Nenhuma edge function importa este
// arquivo (src/lib/agentesIa/chamarIA.test.ts confere): o que roda no ar é o
// gateway.ts, ou nada quando não há chave.
import { custoDaBusca, custoEmDolar, semAcento, TAMANHO_DO_VETOR } from '../../agentes-ia.ts';
import type { PedidoParaIA, ProvedorDeIA } from '../chamar-ia.ts';

export interface IASimulada extends ProvedorDeIA {
  /** Tudo o que foi pedido a ela, na ordem. */
  pedidos: PedidoParaIA[];
  /** Os textos que viraram vetor, na ordem. */
  embutidos: string[];
}

/** Um vetor de mentira: cada palavra cai numa posição. Textos com as mesmas palavras ficam perto. */
export function vetorSimulado(texto: string): number[] {
  const v = new Array<number>(TAMANHO_DO_VETOR).fill(0);
  for (const palavra of semAcento(texto).match(/[a-z0-9]{3,}/g) ?? []) {
    let h = 7;
    for (const c of palavra) h = (h * 31 + c.charCodeAt(0)) % TAMANHO_DO_VETOR;
    v[h] = (v[h] ?? 0) + 1;
  }
  return v;
}

type Resposta = string | { acao: 'responder' | 'passar'; motivo?: string; texto: string; trecho?: string } | Error;

/** Responde na ordem da fila; acabou a fila, repete a última. O resumo (formato texto) recebe um resumo pronto. */
export function criarIASimulada(...fila: Resposta[]): IASimulada {
  const pedidos: PedidoParaIA[] = [];
  const embutidos: string[] = [];
  let i = 0;
  return {
    nome: 'simulada',
    pedidos,
    embutidos,
    embutir(textos) {
      embutidos.push(...textos);
      const tokens = Math.ceil(textos.join('').length / 4);
      return Promise.resolve({ vetores: textos.map(vetorSimulado), tokensEntrada: tokens, custoUsd: custoDaBusca(tokens), custoFonte: 'tabela' as const });
    },
    responder(p) {
      pedidos.push(p);
      let texto = 'Resumo: o cliente perguntou sobre a Loja.';
      if (p.formato !== 'texto') {
        const r = fila[Math.min(i++, fila.length - 1)] ?? { acao: 'responder' as const, texto: 'Olá!' };
        if (r instanceof Error) return Promise.reject(r);
        texto = typeof r === 'string' ? r : JSON.stringify({ motivo: 'nenhum', trecho: '', ...r });
      }
      return Promise.resolve({ texto, tokensEntrada: 1000, tokensSaida: 100, custoUsd: custoEmDolar(p.modelo, 1000, 100), custoFonte: 'tabela' as const, modelo: p.modelo });
    },
  };
}
