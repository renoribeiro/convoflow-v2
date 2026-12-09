import { describe, expect, it } from 'vitest';
import { REGRAS_FIXAS, TETO_PADRAO_CENTAVOS, conferirResposta, instrucoesDeSeguranca } from './regrasDeSeguranca';

describe('regras fixas dos Agentes de IA', () => {
  it('as cinco regras pedidas pelo dono, nesta ordem', () => {
    expect(REGRAS_FIXAS.map((r) => r.chave)).toEqual([
      'assistente_virtual',
      'sem_pagamento',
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
    expect(t).toContain('passe a conversa');
    expect(t.split('\n')).toHaveLength(5); // título + 4 regras (o teto é do servidor)
    expect(instrucoesDeSeguranca('  ')).toContain('assistente virtual da Loja a Loja');
  });

  it('textos da tela sem hífen nem travessão', () => {
    for (const r of REGRAS_FIXAS) expect(r.titulo).not.toMatch(/[-‐‑‒–—―]/);
  });
});

describe('conferência da resposta antes de sair', () => {
  const segura = (t: string) => conferirResposta(t);

  it('resposta comum passa', () => {
    expect(segura('Abrimos de segunda a sábado, das 9h às 18h. Aceitamos cartão e PIX na loja.')).toEqual({ ok: true });
    expect(segura('Veja nosso catálogo em https://www.lojaexemplo.com.br/catalogo')).toEqual({ ok: true });
    expect(segura('Nosso telefone é (11) 99999-9999.')).toEqual({ ok: true });
  });

  it('segura chave e código PIX', () => {
    expect(segura('Pode mandar para a chave PIX 12345678900')).toMatchObject({ ok: false, regra: 'sem_pagamento' });
    expect(segura('Segue o pix copia e cola:')).toMatchObject({ ok: false });
    expect(segura('00020126580014br.gov.bcb.pix0136aaaa')).toMatchObject({ ok: false });
    expect(segura('Seu código do pix é este')).toMatchObject({ ok: false });
  });

  it('segura boleto (linha digitável) e dados de conta', () => {
    expect(segura('23793.38128 60000.000003 00000.000408 1 84340000010000')).toMatchObject({ ok: false, motivo: 'A resposta tinha código de boleto.' });
    expect(segura('Use o código de barras abaixo')).toMatchObject({ ok: false });
    expect(segura('Banco 001, agência 1234, conta corrente 56789-0')).toMatchObject({ ok: false, motivo: 'A resposta tinha dados de conta bancária.' });
  });

  it('segura link de pagamento', () => {
    expect(segura('Pague aqui: https://mpago.la/2abcXYZ')).toMatchObject({ ok: false, motivo: 'A resposta tinha um link de pagamento.' });
    expect(segura('Link: https://buy.stripe.com/test_00abc')).toMatchObject({ ok: false });
    expect(segura('acesse pagseguro.uol.com.br/checkout/123')).toMatchObject({ ok: false });
    expect(segura('https://www.lojaexemplo.com.br/pagamento?pedido=10')).toMatchObject({ ok: false });
  });

  it('texto vazio ou nulo não quebra', () => {
    expect(conferirResposta('')).toEqual({ ok: true });
    expect(conferirResposta(undefined as unknown as string)).toEqual({ ok: true });
  });
});
