/**
 * Nenhum pedido à IA sai sem as duas exigências (2026-12-27):
 *   - zeroDataRetention: o fornecedor não guarda a conversa;
 *   - disallowPromptTraining: o fornecedor não treina com ela.
 * É o que sustenta a seção 12 da Política de Privacidade com o agente rodando
 * no crédito grátis do Vercel AI Gateway (por padrão o Gateway NÃO filtra).
 *
 * Prova por dentro: um fetch de mentira guarda o corpo de todo pedido que o
 * adaptador manda (conversa, resumo, estudo, teste e vetores da busca, inclusive
 * o "um por vez" quando o servidor recusa vários). Nada sai para a internet.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { chamarIA, montarPedido, resumirConversa, tarefaDeApoio, type ContextoDaChamada } from '../../../supabase/functions/_shared/ia/chamar-ia.ts';
import { criarGateway, OPCOES_DO_GATEWAY } from '../../../supabase/functions/_shared/ia/provedores/gateway.ts';

const RAIZ = path.resolve(__dirname, '../../..');

interface Pedido {
  endereco: string;
  corpo: { providerOptions?: { gateway?: Record<string, unknown> } } & Record<string, unknown>;
}

/** Um fetch que responde como o Gateway e guarda cada corpo enviado. */
function gatewayGravado(opcoes: { vetoresUmPorVez?: boolean } = {}) {
  const pedidos: Pedido[] = [];
  const buscar = async (endereco: string, init: RequestInit) => {
    const corpo = JSON.parse(String(init.body)) as Pedido['corpo'];
    pedidos.push({ endereco, corpo });
    if (endereco.endsWith('/embeddings')) {
      const input = corpo.input as string[];
      if (opcoes.vetoresUmPorVez && input.length > 1) return new Response('', { status: 400 });
      return Response.json({ data: input.map((_, index) => ({ index, embedding: [index] })), usage: { prompt_tokens: 10 } });
    }
    const conteudo = corpo.response_format
      ? JSON.stringify({ acao: 'responder', motivo: 'nenhum', texto: 'Olá! Como posso ajudar?', trecho: '' })
      : 'Resumo curto.';
    return Response.json({ choices: [{ message: { content: conteudo } }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
  };
  return { pedidos, provedor: criarGateway('FAKE', buscar as never)! };
}

const ctx = (): ContextoDaChamada => ({
  agente: { nome: 'Bia', funcao: 'atendimento', tom: 'amigavel', site: null },
  nomeDaLoja: 'Centro',
  conhecimento: 'Abrimos de segunda a sexta, das 9h às 18h.',
  conversa: [{ de: 'cliente', texto: 'Oi' }],
  modelo: 'google/gemini-3.8-flash',
  bloqueios: [],
  primeiraResposta: false,
});

describe('todo pedido à IA leva as duas exigências', () => {
  it('as opções são exatamente as duas, ligadas, e não mudam em tempo de execução', () => {
    expect(OPCOES_DO_GATEWAY).toEqual({ zeroDataRetention: true, disallowPromptTraining: true });
    expect(Object.isFrozen(OPCOES_DO_GATEWAY)).toBe(true);
  });

  it('conversa, resumo, estudo, teste e vetores: nenhum pedido sai sem elas', async () => {
    const { pedidos, provedor } = gatewayGravado({ vetoresUmPorVez: true });
    const registrarGasto = async () => undefined;
    // Conversa e teste (o teste usa o mesmo chamarIA).
    await chamarIA(ctx(), { provedor, registrarGasto });
    // Resumo para quem assume.
    await resumirConversa([{ de: 'cliente', texto: 'Quero trocar' }], 'google/gemini-3.5-flash-lite', { provedor, registrarGasto });
    // Estudo das conversas da equipe.
    await tarefaDeApoio(
      { modelo: 'google/gemini-3.5-flash-lite', instrucoes: 'x', texto: 'y', formato: 'aprendizado', maximoDeTokens: 100, bloqueios: [] },
      { provedor, registrarGasto },
    );
    // O pedido montado direto, e os vetores (um lote recusado vira um por um).
    await provedor.responder(montarPedido(ctx()));
    await provedor.embutir!(['a', 'b']);

    expect(pedidos.length).toBeGreaterThanOrEqual(7);
    for (const p of pedidos) {
      expect(p.corpo.providerOptions?.gateway, p.endereco).toMatchObject({ zeroDataRetention: true, disallowPromptTraining: true });
    }
    expect(pedidos.some((p) => p.endereco.endsWith('/embeddings'))).toBe(true);
    expect(pedidos.some((p) => p.endereco.endsWith('/chat/completions'))).toBe(true);
  });

  it('o Gateway sem fornecedor que cumpra: a chamada falha e a conversa vai para a equipe', async () => {
    const recusa = criarGateway('FAKE', (async () => new Response('', { status: 400 })) as never)!;
    const r = await chamarIA(ctx(), { provedor: recusa, registrarGasto: async () => undefined });
    expect(r).toMatchObject({ ok: false, motivo: 'falha_da_ia' });
  });

  it('só o adaptador monta pedido para a IA, e os dois corpos usam as mesmas opções', () => {
    const fonte = fs.readFileSync(path.join(RAIZ, 'supabase/functions/_shared/ia/provedores/gateway.ts'), 'utf8');
    expect(fonte.match(/providerOptions:/g)?.length).toBe(2);
    expect(fonte.match(/providerOptions: providerOptions\(\)/g)?.length).toBe(2);
    expect(fonte).not.toMatch(/disallowPromptTraining:\s*false|zeroDataRetention:\s*false/);
  });
});
