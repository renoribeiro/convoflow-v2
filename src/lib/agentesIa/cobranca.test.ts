/** As frases e as travas da cobrança dos Agentes de IA na tela. */
import { describe, expect, it } from 'vitest';
import { situacaoDoComplemento, textoDaCobranca } from './cobranca';

const conta = (x: Partial<Parameters<typeof situacaoDoComplemento>[0]> = {}) => ({ complemento: 'desligado' as const, ate: null, assinatura: null, ...x });

describe('o interruptor do complemento', () => {
  it('Conta sem assinatura: liga sem preço, sem cobrança', () => {
    expect(situacaoDoComplemento(conta(), null)).toEqual({ ligado: false, travado: false, texto: '' });
    expect(situacaoDoComplemento(conta({ complemento: 'manual' }), null)).toMatchObject({ ligado: true, travado: false });
  });

  it('Conta que paga: travado até existir o preço', () => {
    expect(situacaoDoComplemento(conta({ assinatura: 'active' }), null)).toMatchObject({ ligado: false, travado: true });
    expect(situacaoDoComplemento(conta({ assinatura: 'active' }), 9700)).toMatchObject({ ligado: false, travado: false });
  });

  it('quem já paga consegue desligar mesmo com o preço tirado', () => {
    expect(situacaoDoComplemento(conta({ complemento: 'pago', assinatura: 'active' }), null)).toMatchObject({ ligado: true, travado: false });
  });

  it('teste grátis e pagamento pendente: travado', () => {
    expect(situacaoDoComplemento(conta({ complemento: 'teste_gratis', assinatura: 'trialing' }), 9700).travado).toBe(true);
    expect(situacaoDoComplemento(conta({ complemento: 'pago', assinatura: 'past_due' }), 9700)).toMatchObject({ ligado: true, travado: true });
  });

  it('desligado no meio do mês diz até quando funciona', () => {
    const s = situacaoDoComplemento(conta({ complemento: 'ate_fim_do_ciclo', ate: '2026-12-20T12:00:00Z', assinatura: 'active' }), 9700);
    expect(s).toEqual({ ligado: false, travado: false, texto: 'Desligado. Funciona até 20/12/2026.' });
  });
});

describe('a coluna "Na fatura"', () => {
  it('cada situação que o banco devolve tem uma frase', () => {
    for (const e of ['absorvido', 'mes_aberto', 'a_lancar', 'lancada', 'paga', 'nao_cobrada']) expect(textoDaCobranca(e), e).not.toBe('');
    expect(textoDaCobranca('nao_cobrada', 'sem_assinatura')).toBe('Não cobrado: Conta sem assinatura');
    expect(textoDaCobranca(undefined)).toBe('');
  });
});
