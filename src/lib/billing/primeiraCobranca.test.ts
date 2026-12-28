/**
 * O que a tela diz antes de assinar (achados C24 e item 7 do checkup de
 * assinatura): o total com as Lojas extras e quando a primeira cobrança sai.
 * O teste grátis segue a regra do servidor (trialDaysForCheckout) e, na
 * dúvida, a tela não promete.
 */
import { describe, expect, it } from 'vitest';
import {
  linhasDaConfirmacao,
  rotuloDeAssinarComLojas,
  temTesteGratis,
  textoDaPrimeiraCobranca,
  totalDaAssinatura,
} from './primeiraCobranca';
import { trialDaysForCheckout } from '../../../supabase/functions/_shared/subscription-state';

const AGORA = new Date('2027-02-01T15:00:00Z');

describe('o total', () => {
  it('plano mais as Lojas extras', () => {
    expect(totalDaAssinatura(0)).toBe(49990);
    expect(totalDaAssinatura(2)).toBe(49990 + 2 * 9990);
    expect(linhasDaConfirmacao(2)).toEqual([
      'Plano Gerente com 5 Lojas incluídas: R$ 499,90 por mês.',
      '2 Lojas extras: R$ 199,80 por mês.',
      'Total: R$ 699,70 por mês.',
    ]);
  });

  it('o botão diz que é para assinar', () => {
    expect(rotuloDeAssinarComLojas(1)).toBe('Assinar com 1 Loja extra');
    expect(rotuloDeAssinarComLojas(3)).toBe('Assinar com 3 Lojas extras');
  });
});

describe('a primeira cobrança', () => {
  it('Conta liberada à mão que nunca assinou: 7 dias grátis e a data real', () => {
    expect(textoDaPrimeiraCobranca({ forma: 'cartao', ofertaLigada: true, resposta: 'disponivel', lojasExtras: 2, agora: AGORA })).toBe(
      'Você ganha 7 dias grátis. A primeira cobrança no cartão, de R$ 699,70, é em 08/02/2027.',
    );
  });

  it('sem teste (já assinou, documento já usou, oferta desligada): hoje', () => {
    for (const [oferta, resposta] of [[true, 'conta_ja_assinou'], [true, 'documento_ja_usou'], [false, 'disponivel']] as const) {
      expect(textoDaPrimeiraCobranca({ forma: 'cartao', ofertaLigada: oferta, resposta, agora: AGORA })).toBe(
        'A primeira cobrança no cartão, de R$ 499,90, é hoje.',
      );
    }
  });

  it('sem resposta do servidor: não promete nem nega o teste', () => {
    const t = textoDaPrimeiraCobranca({ forma: 'cartao', ofertaLigada: true, resposta: null, agora: AGORA });
    expect(t).not.toMatch(/grátis|hoje/);
    expect(t).toContain('página de pagamento do Stripe');
  });

  it('boleto: sem teste grátis, com o total', () => {
    expect(textoDaPrimeiraCobranca({ forma: 'boleto', ofertaLigada: true, resposta: 'disponivel', lojasExtras: 1 })).toBe(
      'Um boleto de R$ 599,80 sai agora e vale 5 dias. No boleto não há teste grátis.',
    );
  });

  it('a tela e o servidor dão o mesmo teste (trialDaysForCheckout)', () => {
    // Conta sem assinatura (liberada à mão), oferta ligada, documento sem teste.
    expect((trialDaysForCheckout({ subscription_id: null, ofertaLigada: true, documentoJaTeveTeste: false }) ?? 0) > 0).toBe(
      temTesteGratis(true, 'disponivel'),
    );
    expect((trialDaysForCheckout({ subscription_id: null, ofertaLigada: true, documentoJaTeveTeste: true }) ?? 0) > 0).toBe(
      temTesteGratis(true, 'documento_ja_usou'),
    );
    expect((trialDaysForCheckout({ subscription_id: 'sub_FAKE', ofertaLigada: true, documentoJaTeveTeste: false }) ?? 0) > 0).toBe(
      temTesteGratis(true, 'conta_ja_assinou'),
    );
    expect((trialDaysForCheckout({ subscription_id: null, ofertaLigada: false, documentoJaTeveTeste: false }) ?? 0) > 0).toBe(
      temTesteGratis(false, 'disponivel'),
    );
  });
});
