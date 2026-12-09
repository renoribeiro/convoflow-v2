import { describe, expect, it } from 'vitest';
import { estaLendo, quantasPaginas, situacaoDoSite, type LinhaDoSite } from './siteDaLoja';

const AGORA = Date.parse('2026-12-09T15:00:00Z');
const linha = (mudar: Partial<LinhaDoSite> = {}): LinhaDoSite => ({
  endereco: 'loja.example',
  estado: 'pronto',
  paginas_lidas: 12,
  limite_paginas: 50,
  aviso: null,
  terminado_em: '2026-12-09T14:00:00Z',
  updated_at: '2026-12-09T14:59:00Z',
  ...mudar,
});

describe('a leitura do site na tela', () => {
  it('nunca leu', () => {
    expect(situacaoDoSite(null, AGORA)).toEqual({ lendo: false, contador: '0 de 50 páginas lidas', porcentagem: 0, aviso: null, falhou: false });
  });

  it('lendo: o contador anda', () => {
    expect(situacaoDoSite(linha({ estado: 'lendo', paginas_lidas: 25 }), AGORA)).toEqual({
      lendo: true, contador: '25 de 50 páginas lidas', porcentagem: 50, aviso: null, falhou: false,
    });
  });

  it('parou no meio: deixa ler de novo', () => {
    const parada = linha({ estado: 'lendo', updated_at: '2026-12-09T14:54:00Z' });
    expect(estaLendo(parada, AGORA)).toBe(false);
    expect(situacaoDoSite(parada, AGORA)).toMatchObject({ lendo: false, falhou: true, aviso: 'A leitura parou no meio. Leia de novo.' });
  });

  it('pronto com aviso, e falha', () => {
    expect(situacaoDoSite(linha({ aviso: 'O site tem mais páginas.' }), AGORA)).toMatchObject({ falhou: false, aviso: 'O site tem mais páginas.' });
    expect(situacaoDoSite(linha({ estado: 'falhou', paginas_lidas: 0, aviso: 'Não abriu.' }), AGORA)).toMatchObject({ falhou: true, aviso: 'Não abriu.' });
  });

  it('uma página, duas páginas', () => {
    expect(quantasPaginas(1)).toBe('1 página');
    expect(quantasPaginas(2)).toBe('2 páginas');
  });
});
