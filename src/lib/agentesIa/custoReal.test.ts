/**
 * O gasto gravado é o que foi gasto de verdade (2026-12-27):
 *   - o custo que o Gateway devolve em cada resposta, quando vem;
 *   - sem ele, o preço do modelo que RESPONDEU (as regras do Vercel trocam o
 *     modelo pedido), nunca o do pedido;
 *   - sem saber quem respondeu, o preço mais caro que conhecemos.
 * E a tela do administrador diz qual modelo responde hoje, sem "Mais barato"
 * nem "Mais caro". Tudo com um fetch de mentira: nenhuma chamada de IA.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { montarPedido, type ContextoDaChamada } from '../../../supabase/functions/_shared/ia/chamar-ia.ts';
import { criarGateway, MODELO_DESCONHECIDO, modeloQueRespondeu } from '../../../supabase/functions/_shared/ia/provedores/gateway.ts';
import { comoRodaHoje, custoDaResposta, custoEmDolar, MODELOS, modelosPara, ROTA_NO_GATEWAY } from './modelos';

const RAIZ = path.resolve(__dirname, '../../..');
const ler = (p: string) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
const MILHAO = 1_000_000;

const ctx = (modelo = 'google/gemini-3.8-flash'): ContextoDaChamada => ({
  agente: { nome: 'Bia', funcao: 'atendimento', tom: 'amigavel', site: null },
  nomeDaLoja: 'Centro',
  conhecimento: 'Abrimos de segunda a sexta.',
  conversa: [{ de: 'cliente', texto: 'Oi' }],
  modelo,
  bloqueios: [],
  primeiraResposta: false,
  jeito: null,
});

const responde = (extra: Record<string, unknown>, mensagem: Record<string, unknown> = {}) =>
  criarGateway('FAKE', (async () =>
    Response.json({
      choices: [{ message: { content: 'x', ...mensagem } }],
      usage: { prompt_tokens: MILHAO, completion_tokens: MILHAO },
      ...extra,
    })) as never)!;

describe('custoDaResposta', () => {
  it('o custo do Gateway vem primeiro, em número ou texto', () => {
    expect(custoDaResposta({ cost: '0.00012' }, null, MILHAO, MILHAO)).toEqual({ custoUsd: 0.00012, fonte: 'gateway' });
    expect(custoDaResposta({ cost: 0.5, marketCost: 9 }, null, MILHAO, MILHAO)).toEqual({ custoUsd: 0.5, fonte: 'gateway' });
  });

  it('custo zero (crédito grátis) usa o preço de mercado, para o limite valer', () => {
    expect(custoDaResposta({ cost: 0, marketCost: '0.0002' }, null, MILHAO, MILHAO)).toEqual({ custoUsd: 0.0002, fonte: 'gateway' });
  });

  it('sem custo, a tabela pelo modelo que respondeu', () => {
    expect(custoDaResposta({}, 'google/gemini-2.5-flash-lite', MILHAO, MILHAO)).toEqual({ custoUsd: 0.5, fonte: 'tabela' });
    expect(custoDaResposta(null, 'google/gemini-2.5-flash-lite', MILHAO, MILHAO).custoUsd).toBeCloseTo(0.5);
    expect(custoDaResposta({ cost: 'abc', marketCost: -1 }, 'google/gemini-2.5-flash', MILHAO, MILHAO)).toEqual({ custoUsd: 2.8, fonte: 'tabela' });
  });

  it('modelo desconhecido: o preço mais caro', () => {
    expect(custoEmDolar(null, MILHAO, MILHAO)).toBeCloseTo(12);
    expect(custoEmDolar('outro/modelo', MILHAO, MILHAO)).toBeCloseTo(12);
  });
});

describe('o Gateway diz quem respondeu', () => {
  it('a regra do Vercel trocou o modelo: grava quem respondeu e o preço dele', async () => {
    const g = responde({ model: 'google/gemini-3.8-flash' }, {
      provider_metadata: { gateway: { routing: { originalModelId: 'google/gemini-3.8-flash', canonicalSlug: 'google/gemini-2.5-flash-lite' } } },
    });
    const r = await g.responder(montarPedido(ctx()));
    expect(r.modelo).toBe('google/gemini-2.5-flash-lite');
    expect(r.custoFonte).toBe('tabela');
    expect(r.custoUsd).toBeCloseTo(0.5); // 0,10 + 0,40; o do pedido daria 4,50
  });

  it('com o custo na resposta, grava o custo', async () => {
    const g = responde({}, { provider_metadata: { gateway: { cost: '0.000321', routing: { canonicalSlug: 'google/gemini-2.5-flash-lite' } } } });
    const r = await g.responder(montarPedido(ctx()));
    expect(r).toMatchObject({ custoUsd: 0.000321, custoFonte: 'gateway', modelo: 'google/gemini-2.5-flash-lite' });
  });

  it('o custo também vale no topo da resposta', async () => {
    const r = await responde({ provider_metadata: { gateway: { cost: 0.01 } }, model: 'google/gemini-2.5-flash-lite' }).responder(montarPedido(ctx()));
    expect(r).toMatchObject({ custoUsd: 0.01, custoFonte: 'gateway', modelo: 'google/gemini-2.5-flash-lite' });
  });

  it('o nome do pedido nunca conta como resposta', async () => {
    const r = await responde({ model: 'google/gemini-3.8-flash' }).responder(montarPedido(ctx()));
    expect(r.modelo).toBe(MODELO_DESCONHECIDO);
    expect(r.custoUsd).toBeCloseTo(12); // o mais caro, nunca o preço do pedido
    expect(modeloQueRespondeu({}, 'google/gemini-3.8-flash')).toBeNull();
  });
});

describe('quem grava o gasto', () => {
  it.each([
    ['supabase/functions/agente-ia/index.ts', 'r'],
    ['supabase/functions/agente-ia-teste/index.ts', 'r'],
    ['supabase/functions/agente-ia-estudo/index.ts', 'x'],
  ])('%s grava quem respondeu, o pedido e a fonte', (arquivo, v) => {
    const s = ler(arquivo);
    expect(s).toContain(`p_modelo: ${v}.modelo,`);
    expect(s).toContain('p_modelo_pedido: modelo,');
    expect(s).toContain(`p_fonte: ${v}.custoFonte,`);
  });

  it('a busca grava a fonte do custo', () => {
    expect(ler('supabase/functions/_shared/ia/busca-no-banco.ts')).toContain('p_fonte: fonte,');
  });
});

describe('a tela do administrador', () => {
  it('cada opção diz o que roda hoje', () => {
    expect(comoRodaHoje('google/gemini-3.8-flash')).toBe('Hoje responde com Gemini 2.5 Flash Lite (regra do Vercel). Funciona no crédito grátis.');
    expect(comoRodaHoje('google/gemini-3.5-flash-lite')).toBe('Hoje responde com Gemini 2.5 Flash Lite (regra do Vercel). Funciona no crédito grátis.');
    for (const m of MODELOS.filter((x) => x.fornecedor === 'Claude')) {
      expect(comoRodaHoje(m.id)).toBe('Precisa de crédito pago no Vercel. Sem ele o agente não responde e a conversa vai para a equipe.');
    }
    for (const uso of ['conversa', 'apoio'] as const) for (const m of modelosPara(uso)) expect(comoRodaHoje(m.id)).not.toBe('');
  });

  it('toda regra aponta para um modelo com preço', () => {
    for (const destino of Object.values(ROTA_NO_GATEWAY)) {
      expect(custoEmDolar(destino, MILHAO, MILHAO)).toBeLessThan(12);
    }
  });

  it('"Mais barato" e "Mais caro" saíram', () => {
    for (const arquivo of ['src/lib/agentesIa/modelos.ts', 'src/pages/dashboard/admin/AgentesIaAdminPage.tsx']) {
      expect(ler(arquivo)).not.toMatch(/Mais barato|Mais caro/);
    }
    expect(ler('src/pages/dashboard/admin/AgentesIaAdminPage.tsx')).toContain('comoRodaHoje(');
  });
});
