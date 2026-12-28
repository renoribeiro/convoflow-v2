/**
 * A porta única do servidor para chamar "a IA"
 * (supabase/functions/_shared/ia/chamar-ia.ts) e o adaptador do Vercel AI
 * Gateway. Nenhum teste sai para a internet: a IA é simulada, ou o fetch é.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  chamarIA,
  comApresentacao,
  lerResposta,
  montarPedido,
  resumirConversa,
  type ContextoDaChamada,
} from '../../../supabase/functions/_shared/ia/chamar-ia.ts';
import { corpoDoPedido, criarGateway } from '../../../supabase/functions/_shared/ia/provedores/gateway.ts';
import { criarIASimulada } from '../../../supabase/functions/_shared/ia/provedores/simulada.ts';

const RAIZ = path.resolve(__dirname, '../../..');

const ctx = (mudar: Partial<ContextoDaChamada> = {}): ContextoDaChamada => ({
  agente: { nome: 'Bia', funcao: 'vendas', tom: 'amigavel', site: 'lojaexemplo.com.br' },
  nomeDaLoja: 'Loja Exemplo',
  conhecimento: 'Abrimos de segunda a sábado, das 9h às 13h. Corte: R$ 50.',
  conversa: [{ de: 'cliente', texto: 'Oi, vocês abrem sábado?' }],
  modelo: 'google/gemini-3.8-flash',
  bloqueios: [],
  primeiraResposta: false,
  ...mudar,
});
const gravar = () => vi.fn(async () => undefined);

/** Os arquivos .ts (sem teste) de uma pasta que casam com o padrão. */
function achar(pasta: string, padrao: RegExp): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(pasta, e.name);
    if (e.isDirectory()) return achar(p, padrao);
    const casa = /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && padrao.test(fs.readFileSync(p, 'utf8'));
    return casa ? [path.relative(RAIZ, p).replace(/\\/g, '/')] : [];
  });
}

describe('sem a chave, nada sai', () => {
  it('sem fornecedor: recusa em silêncio e não grava gasto', async () => {
    const registrarGasto = gravar();
    await expect(chamarIA(ctx(), { provedor: null, registrarGasto })).resolves.toEqual({
      ok: false,
      motivo: 'ia_nao_configurada',
      silencioso: true,
    });
    expect(registrarGasto).not.toHaveBeenCalled();
  });

  it('o Gateway não existe sem a chave', () => {
    const buscar = vi.fn();
    for (const chave of [undefined, null, '', '   ']) expect(criarGateway(chave, buscar as never)).toBeNull();
    expect(buscar).not.toHaveBeenCalled();
  });

  it('o site não conhece a chave nem o endereço do Gateway; no servidor, o endereço mora num arquivo só', () => {
    expect(achar(path.join(RAIZ, 'src'), /AI_GATEWAY_API_KEY|ai-gateway\.vercel\.sh/)).toEqual([]);
    expect(achar(path.join(RAIZ, 'supabase/functions'), /ai-gateway\.vercel\.sh/)).toEqual([
      'supabase/functions/_shared/ia/provedores/gateway.ts',
    ]);
  });

  it('nenhuma edge function usa a IA simulada', () => {
    expect(achar(path.join(RAIZ, 'supabase/functions'), /from ['"][^'"]*simulada/)).toEqual([]);
  });

  it('a porta não fala com ninguém de fora', () => {
    const fonte = fs.readFileSync(path.join(RAIZ, 'supabase/functions/_shared/ia/chamar-ia.ts'), 'utf8');
    expect(fonte).not.toMatch(/fetch\(|Deno\.env|https?:\/\/|npm:|esm\.sh/);
  });
});

describe('o pedido', () => {
  it('agendamento: anota e passa, nunca diz que um horário está livre (sem agenda ligada)', () => {
    const t = montarPedido(ctx({ agente: { ...ctx().agente, funcao: 'agendamento' } })).instrucoes;
    expect(t).toContain('anotar o dia e o horário que o cliente prefere e passar para a equipe confirmar');
    expect(t).toContain('nunca diga que um dia ou horário está livre, reservado ou marcado');
    expect(t).not.toContain('ajudar o cliente a escolher dia e horário');
  });

  it('as regras fixas vêm antes de quem é o agente', () => {
    const p = montarPedido(ctx());
    expect(p.instrucoes.indexOf('Regras que valem acima')).toBe(0);
    expect(p.instrucoes.indexOf('chave PIX')).toBeLessThan(p.instrucoes.indexOf('Você é Bia'));
    expect(p.instrucoes).toContain('Você é Bia, assistente virtual da Loja Exemplo.');
    expect(p.instrucoes).not.toContain('Loja Loja');
    // Loja sem "Loja" no nome: a palavra entra uma vez, nas regras e no "Você é".
    const centro = montarPedido(ctx({ nomeDaLoja: 'Centro' })).instrucoes;
    expect(centro).toContain('assistente virtual da Loja Centro.');
    expect(centro).toContain('Você é Bia, assistente virtual da Loja Centro.');
    expect(montarPedido(ctx({ nomeDaLoja: '' })).instrucoes).not.toMatch(/Loja a Loja|Loja Loja/);
    expect(p.instrucoes).toContain('lojaexemplo.com.br');
    expect(montarPedido(ctx({ agente: { ...ctx().agente, site: null } })).instrucoes).toContain('não mande link nenhum');
  });

  it('o Gateway recebe o modelo escolhido, o conhecimento e a conversa começando pelo cliente', () => {
    const corpo = corpoDoPedido(
      montarPedido(
        ctx({
          modelo: 'anthropic/claude-sonnet-5.5',
          conversa: [
            { de: 'equipe', texto: 'campanha' },
            { de: 'cliente', texto: 'Oi' },
            { de: 'agente', texto: 'Olá' },
            { de: 'cliente', texto: 'Preço?' },
          ],
        }),
      ),
    ) as { model: string; messages: Array<{ role: string; content: string }>; providerOptions: unknown };
    expect(corpo.model).toBe('anthropic/claude-sonnet-5.5');
    expect(corpo.messages.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(corpo.messages[0]?.content).toContain('<conhecimento>');
    expect(corpo.providerOptions).toEqual({ gateway: { zeroDataRetention: true, disallowPromptTraining: true } });
  });

  it('a chave vai só no cabeçalho, e o erro não a repete', async () => {
    const buscar = vi.fn(async () => new Response('corpo do erro com FAKE-CHAVE', { status: 402 }));
    const g = criarGateway('FAKE-CHAVE', buscar as never)!;
    await expect(g.responder(montarPedido(ctx()))).rejects.toThrow('gateway 402');
    const [endereco, init] = buscar.mock.calls[0] as unknown as [string, RequestInit];
    expect(endereco).toBe('https://ai-gateway.vercel.sh/v1/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer FAKE-CHAVE');
    expect(init.body).not.toContain('FAKE-CHAVE');
  });

  it('o custo sai da contagem de tokens; sem saber quem respondeu, pelo preço mais caro; sem contagem, estima por cima', async () => {
    const corpo = { choices: [{ message: { content: 'x' } }] };
    const com = criarGateway('FAKE', (async () => Response.json({ ...corpo, usage: { prompt_tokens: 1_000_000, completion_tokens: 1_000_000 } })) as never)!;
    expect((await com.responder(montarPedido(ctx()))).custoUsd).toBeCloseTo(12);
    const sem = criarGateway('FAKE', (async () => Response.json(corpo)) as never)!;
    expect((await sem.responder(montarPedido(ctx()))).tokensEntrada).toBeGreaterThan(500);
  });

  it('modelo fora da lista não sai', async () => {
    const buscar = vi.fn();
    const pedido = { ...montarPedido(ctx()), modelo: 'outra/ia' };
    await expect(criarGateway('FAKE', buscar as never)!.responder(pedido)).rejects.toThrow();
    expect(buscar).not.toHaveBeenCalled();
  });
});

describe('a resposta', () => {
  it('responde e grava o gasto com o modelo', async () => {
    const registrarGasto = gravar();
    const provedor = criarIASimulada({ acao: 'responder', texto: 'Abrimos sim, sábado das 9h às 13h!', trecho: 'Abrimos de segunda a sábado, das 9h às 13h.' });
    await expect(chamarIA(ctx(), { provedor, registrarGasto })).resolves.toEqual({
      ok: true,
      texto: 'Abrimos sim, sábado das 9h às 13h!',
    });
    expect(registrarGasto).toHaveBeenCalledWith('google/gemini-3.8-flash', expect.objectContaining({ tokensEntrada: 1000, tokensSaida: 100 }));
  });

  it.each(['teto_atingido', 'complemento_desligado', 'loja_nao_liberada', 'sem_teto', 'ia_nao_configurada'])('bloqueio %s: nem chama', async (b) => {
    const provedor = criarIASimulada('x');
    const r = await chamarIA(ctx({ bloqueios: [b] }), { provedor, registrarGasto: gravar() });
    expect(r).toMatchObject({ ok: false, silencioso: true, motivo: b === 'teto_atingido' ? 'teto_atingido' : 'bloqueado' });
    expect(provedor.pedidos).toHaveLength(0);
  });

  it('a primeira resposta sempre diz que é assistente virtual', async () => {
    const provedor = criarIASimulada({ acao: 'responder', texto: 'Abrimos sim!', trecho: 'Abrimos de segunda a sábado' });
    const r = await chamarIA(ctx({ primeiraResposta: true }), { provedor, registrarGasto: gravar() });
    expect(r).toEqual({ ok: true, texto: 'Oi! Aqui é Bia, assistente virtual da Loja Exemplo.\n\nAbrimos sim!' });
    expect(comApresentacao('Sou a Bia, assistente virtual.', 'Bia', 'Loja')).toBe('Sou a Bia, assistente virtual.');
    expect(comApresentacao('Abrimos sim!', 'Bia', 'Centro')).toBe('Oi! Aqui é Bia, assistente virtual da Loja Centro.\n\nAbrimos sim!');
  });

  it.each([
    ['preço que a Loja não ensinou', 'O corte custa R$ 45.'],
    ['PIX', 'Pague na chave PIX 12345678900'],
    ['link de fora', 'Veja https://outra.com.br'],
  ])('segurada: %s', async (_n, texto) => {
    const registrarGasto = gravar();
    const r = await chamarIA(ctx(), { provedor: criarIASimulada({ acao: 'responder', texto }), registrarGasto });
    expect(r).toMatchObject({ ok: false, motivo: 'resposta_segurada', silencioso: false });
    expect(registrarGasto).toHaveBeenCalledTimes(1); // custou, então conta
  });

  it.each(['pediu_pessoa', 'nao_sabe', 'reclamacao', 'pagamento'])('a IA passa: %s', async (motivo) => {
    const provedor = criarIASimulada({ acao: 'passar', motivo, texto: '' });
    expect(await chamarIA(ctx(), { provedor, registrarGasto: gravar() })).toEqual({ ok: false, motivo, silencioso: false });
  });

  it('texto solto, JSON torto ou resposta vazia: nunca vai para o cliente', async () => {
    for (const bruto of ['Abrimos sim!', '{"acao":"outra","texto":"x"}', '{"acao":"responder","texto":"  "}', '']) {
      const r = await chamarIA(ctx(), { provedor: criarIASimulada(bruto), registrarGasto: gravar() });
      expect(r).toMatchObject({ ok: false, motivo: 'falha_da_ia', silencioso: true });
    }
    expect(lerResposta('```json\n{"acao":"responder","motivo":"nenhum","texto":"Oi"}\n```')).toMatchObject({ acao: 'responder', texto: 'Oi' });
    expect(lerResposta('{"acao":"passar","motivo":"xyz","texto":""}')).toMatchObject({ acao: 'passar', motivo: 'nao_sabe' });
  });

  it('IA fora do ar: passa para uma pessoa, sem mandar nada', async () => {
    const r = await chamarIA(ctx(), { provedor: criarIASimulada(new Error('gateway 503')), registrarGasto: gravar() });
    expect(r).toMatchObject({ motivo: 'falha_da_ia', silencioso: true, detalhe: 'gateway 503' });
  });

  it('gasto que não gravou: a resposta não sai (senão o limite não valeria nada)', async () => {
    const r = await chamarIA(ctx(), {
      provedor: criarIASimulada({ acao: 'responder', texto: 'Oi!' }),
      registrarGasto: async () => {
        throw new Error('banco');
      },
    });
    expect(r).toMatchObject({ ok: false, motivo: 'falha_da_ia', silencioso: true });
  });
});

describe('o resumo para quem assume', () => {
  const conversa = [{ de: 'cliente' as const, texto: 'Quero trocar o vestido' }];

  it('sai do modelo de apoio e conta no gasto', async () => {
    const registrarGasto = gravar();
    const provedor = criarIASimulada();
    expect(await resumirConversa(conversa, 'google/gemini-3.5-flash-lite', { provedor, registrarGasto })).toContain('Resumo');
    expect(provedor.pedidos[0]).toMatchObject({ modelo: 'google/gemini-3.5-flash-lite', formato: 'texto' });
    expect(registrarGasto).toHaveBeenCalledTimes(1);
  });

  it('sem IA, ou sem gravar o gasto: as últimas mensagens do cliente', async () => {
    const simples = 'O cliente escreveu: Quero trocar o vestido';
    expect(await resumirConversa(conversa, 'x', { provedor: null, registrarGasto: gravar() })).toBe(simples);
    const semGravar = async () => {
      throw new Error('x');
    };
    expect(await resumirConversa(conversa, 'google/gemini-3.5-flash-lite', { provedor: criarIASimulada(), registrarGasto: semGravar })).toBe(simples);
  });
});
