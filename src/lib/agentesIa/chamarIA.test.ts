/**
 * A porta única do servidor para chamar "a IA"
 * (supabase/functions/_shared/ia/chamar-ia.ts). Fase 1: nenhum fornecedor
 * escolhido, então nada sai. Com um fornecedor de mentira, as regras de
 * segurança, o teto e a conferência valem antes e depois.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  chamarIA,
  montarPedido,
  provedorEmUso,
  type ContextoDaChamada,
  type ProvedorDeIA,
} from '../../../supabase/functions/_shared/ia/chamar-ia.ts';
import { MENSAGEM_AO_SEGURAR } from './regrasDeSeguranca';

const ctx = (mudar: Partial<ContextoDaChamada> = {}): ContextoDaChamada => ({
  agente: { nome: 'Bia', funcao: 'vendas', tom: 'amigavel', ligado: true },
  nomeDaLoja: 'Loja Exemplo',
  conhecimento: 'Abrimos de segunda a sábado.',
  conversa: [{ de: 'cliente', texto: 'Oi, vocês abrem sábado?' }],
  tetoMensalCentavos: 10_000,
  gastoDoMesCentavos: 0,
  ...mudar,
});

const falso = (texto: string, custoCentavos = 3): ProvedorDeIA & { responder: ReturnType<typeof vi.fn> } => ({
  nome: 'falso',
  responder: vi.fn(async () => ({ texto, custoCentavos })),
});

describe('fase 1: a IA ainda não foi escolhida', () => {
  it('não há fornecedor em uso', () => {
    expect(provedorEmUso()).toBeNull();
  });

  it('toda chamada termina em "ia_nao_escolhida" e passa para uma pessoa, sem mandar nada ao cliente', async () => {
    await expect(chamarIA(ctx())).resolves.toEqual({
      ok: false,
      motivo: 'ia_nao_escolhida',
      passarParaPessoa: true,
      mensagemAoCliente: null,
    });
  });

  it('o arquivo da porta não fala com ninguém de fora', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const aqui = path.dirname(fileURLToPath(import.meta.url));
    const fonte = fs.readFileSync(path.resolve(aqui, '../../../supabase/functions/_shared/ia/chamar-ia.ts'), 'utf8');
    expect(fonte).not.toMatch(/fetch\(|Deno\.env|https?:\/\/|npm:|esm\.sh/);
  });
});

describe('com um fornecedor (de mentira)', () => {
  it('as regras fixas vêm antes de quem é o agente', () => {
    const p = montarPedido(ctx());
    expect(p.instrucoes.indexOf('Regras que valem acima')).toBe(0);
    expect(p.instrucoes.indexOf('chave PIX')).toBeLessThan(p.instrucoes.indexOf('Você é Bia'));
    expect(p.instrucoes).toContain('assistente virtual da Loja Loja Exemplo');
    expect(p.conhecimento).toBe('Abrimos de segunda a sábado.');
  });

  it('responde e registra o gasto', async () => {
    const provedor = falso('Abrimos sim, das 9h às 13h!');
    const registrarGasto = vi.fn(async () => undefined);
    await expect(chamarIA(ctx(), { provedor, registrarGasto })).resolves.toEqual({
      ok: true,
      texto: 'Abrimos sim, das 9h às 13h!',
      custoCentavos: 3,
    });
    expect(registrarGasto).toHaveBeenCalledWith(3);
  });

  it('agente desligado: nem chama', async () => {
    const provedor = falso('x');
    const r = await chamarIA(ctx({ agente: { nome: 'Bia', funcao: 'vendas', tom: 'amigavel', ligado: false } }), { provedor });
    expect(r).toMatchObject({ ok: false, motivo: 'agente_desligado' });
    expect(provedor.responder).not.toHaveBeenCalled();
  });

  it('teto 0 (Loja nova) ou gasto no teto: nem chama', async () => {
    const provedor = falso('x');
    expect(await chamarIA(ctx({ tetoMensalCentavos: 0 }), { provedor })).toMatchObject({ motivo: 'teto_atingido', passarParaPessoa: true });
    expect(await chamarIA(ctx({ gastoDoMesCentavos: 10_000 }), { provedor })).toMatchObject({ motivo: 'teto_atingido' });
    expect(await chamarIA(ctx({ gastoDoMesCentavos: Number.NaN }), { provedor })).toMatchObject({ motivo: 'teto_atingido' });
    expect(provedor.responder).not.toHaveBeenCalled();
  });

  it('resposta com PIX é segurada: o cliente recebe a frase de passar para a equipe', async () => {
    const r = await chamarIA(ctx(), { provedor: falso('Pague na chave PIX 12345678900') });
    expect(r).toEqual({
      ok: false,
      motivo: 'resposta_segurada',
      passarParaPessoa: true,
      mensagemAoCliente: MENSAGEM_AO_SEGURAR,
      detalhe: 'A resposta tinha chave ou código PIX.',
    });
  });

  it('fornecedor fora do ar ou resposta vazia: passa para uma pessoa, sem mandar nada', async () => {
    const quebrado: ProvedorDeIA = { nome: 'quebrado', responder: async () => { throw new Error('503'); } };
    expect(await chamarIA(ctx(), { provedor: quebrado })).toMatchObject({ ok: false, motivo: 'falha_do_provedor', mensagemAoCliente: null, detalhe: '503' });
    expect(await chamarIA(ctx(), { provedor: falso('   ') })).toMatchObject({ ok: false, motivo: 'falha_do_provedor' });
  });

  it('erro ao registrar o gasto não derruba a resposta', async () => {
    const r = await chamarIA(ctx(), { provedor: falso('Oi!'), registrarGasto: async () => { throw new Error('banco'); } });
    expect(r).toMatchObject({ ok: true, texto: 'Oi!' });
  });
});
