import { describe, expect, it } from 'vitest';
import { caminhoEntreTextos } from './linksEntreTextos';

describe('caminhoEntreTextos', () => {
  it('com versão escolhida, leva a mesma versão do outro texto', () => {
    expect(caminhoEntreTextos('politica', '2026-12-29')).toBe('/privacy-policy?versao=2026-12-29');
    expect(caminhoEntreTextos('termos', '2026-12-10')).toBe('/terms-of-service?versao=2026-12-10');
  });
  it('sem versão escolhida, abre a em vigor', () => {
    expect(caminhoEntreTextos('politica', null)).toBe('/privacy-policy');
    expect(caminhoEntreTextos('termos', null)).toBe('/terms-of-service');
  });
  it('versão que o outro texto não tem cai na em vigor', () => {
    expect(caminhoEntreTextos('termos', '2020-01-01')).toBe('/terms-of-service');
  });
});
