// A IA de mentira, SÓ para os testes. Nenhuma edge function importa este
// arquivo (src/lib/agentesIa/chamarIA.test.ts confere): o que roda no ar é o
// gateway.ts, ou nada quando não há chave.
import { custoEmDolar } from '../../agentes-ia.ts';
import type { PedidoParaIA, ProvedorDeIA } from '../chamar-ia.ts';

export interface IASimulada extends ProvedorDeIA {
  /** Tudo o que foi pedido a ela, na ordem. */
  pedidos: PedidoParaIA[];
}

type Resposta = string | { acao: 'responder' | 'passar'; motivo?: string; texto: string } | Error;

/** Responde na ordem da fila; acabou a fila, repete a última. O resumo (formato texto) recebe um resumo pronto. */
export function criarIASimulada(...fila: Resposta[]): IASimulada {
  const pedidos: PedidoParaIA[] = [];
  let i = 0;
  return {
    nome: 'simulada',
    pedidos,
    responder(p) {
      pedidos.push(p);
      let texto = 'Resumo: o cliente perguntou sobre a Loja.';
      if (p.formato !== 'texto') {
        const r = fila[Math.min(i++, fila.length - 1)] ?? { acao: 'responder' as const, texto: 'Olá!' };
        if (r instanceof Error) return Promise.reject(r);
        texto = typeof r === 'string' ? r : JSON.stringify({ motivo: 'nenhum', ...r });
      }
      return Promise.resolve({ texto, tokensEntrada: 1000, tokensSaida: 100, custoUsd: custoEmDolar(p.modelo, 1000, 100) });
    },
  };
}
