import { describe, expect, it } from 'vitest';
import { REGRAS_FIXAS, TETO_PADRAO_CENTAVOS, instrucoesDeSeguranca } from './regrasDeSeguranca';

describe('regras fixas dos Agentes de IA', () => {
  it('as regras pedidas pelo dono, nesta ordem', () => {
    expect(REGRAS_FIXAS.map((r) => r.chave)).toEqual([
      'assistente_virtual',
      'sem_pagamento',
      'so_o_site',
      'sem_promessa',
      'passa_na_duvida',
      'teto_de_gasto',
    ]);
  });

  it('a Loja nova começa sem poder gastar nada', () => {
    expect(TETO_PADRAO_CENTAVOS).toBe(0);
  });

  it('as instruções levam o nome da Loja e todas as regras que vão para a IA', () => {
    const t = instrucoesDeSeguranca('Loja Exemplo');
    expect(t).toContain('assistente virtual da Loja Loja Exemplo');
    expect(t).toContain('chave PIX');
    expect(t).toContain('boleto');
    expect(t).toContain('desconto');
    expect(t).toContain('site da Loja');
    expect(t).toContain('passe a conversa');
    expect(t.split('\n')).toHaveLength(6); // título + 5 regras (o limite de gasto é do servidor)
    expect(instrucoesDeSeguranca('  ')).toContain('assistente virtual da Loja a Loja');
  });

  it('textos da tela sem hífen nem travessão', () => {
    for (const r of REGRAS_FIXAS) expect(r.titulo).not.toMatch(/[-‐‑‒–—―]/);
  });
});
