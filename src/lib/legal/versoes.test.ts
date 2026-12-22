/**
 * As versões dos Termos e da Política (achado C09 do checkup 2026-12): a lista,
 * os textos, os avisos e a versão em vigor no dia.
 */
import { describe, expect, it } from 'vitest';
import {
  VERSOES_DA_POLITICA,
  VERSOES_DOS_TERMOS,
  dataNumerica,
  dataPorExtenso,
  diaAnterior,
  diaEmBrasilia,
  situacaoDaVersao,
  versaoEmVigor,
  versoesFuturas,
} from './versions';
import { AVISOS_DOS_TERMOS } from './avisoDosTermos';
import { TEXTOS_DA_POLITICA, TEXTOS_DOS_TERMOS } from '@/components/legal/textos';

const LISTAS = [
  ['Termos', VERSOES_DOS_TERMOS, TEXTOS_DOS_TERMOS],
  ['Política', VERSOES_DA_POLITICA, TEXTOS_DA_POLITICA],
] as const;

describe.each(LISTAS)('%s', (_nome, versoes, textos) => {
  it('em ordem, só a primeira sem data, e cada uma vale depois de ser escrita', () => {
    expect(versoes[0]!.valeDesde).toBeNull();
    for (let i = 1; i < versoes.length; i++) {
      const v = versoes[i]!;
      const anterior = versoes[i - 1]!;
      expect(v.valeDesde).not.toBeNull();
      expect(v.versao > anterior.versao).toBe(true);
      expect(v.valeDesde! > v.versao).toBe(true);
      if (anterior.valeDesde) expect(v.valeDesde! > anterior.valeDesde).toBe(true);
    }
  });

  it('toda versão tem texto, e todo texto é uma versão da lista', () => {
    expect(Object.keys(textos).sort()).toEqual(versoes.map((v) => v.versao).sort());
  });
});

describe('os avisos', () => {
  it.each(AVISOS_DOS_TERMOS.map((a) => [a.chave, a] as const))('%s anuncia versões da lista com o mesmo dia de valer', (_c, a) => {
    const termos = VERSOES_DOS_TERMOS.find((v) => v.versao === a.versaoDosTermos);
    const politica = VERSOES_DA_POLITICA.find((v) => v.versao === a.versaoDaPolitica);
    expect(termos?.valeDesde).toBe(a.valeDesde);
    expect(politica?.valeDesde).toBe(a.valeDesde);
  });

  it('toda versão com data foi anunciada por um aviso', () => {
    for (const v of [...VERSOES_DOS_TERMOS, ...VERSOES_DA_POLITICA]) {
      if (v.valeDesde === null) continue;
      expect(AVISOS_DOS_TERMOS.some((a) => a.valeDesde === v.valeDesde)).toBe(true);
    }
  });
});

describe('a versão em vigor', () => {
  const LISTA = [
    { versao: '2026-11-09', valeDesde: null },
    { versao: '2026-12-10', valeDesde: '2027-01-09' },
    { versao: '2026-12-29', valeDesde: '2027-01-28' },
  ];

  it('é a última que já começou', () => {
    expect(versaoEmVigor(LISTA, '2026-12-22').versao).toBe('2026-11-09');
    expect(versaoEmVigor(LISTA, '2027-01-08').versao).toBe('2026-11-09');
    expect(versaoEmVigor(LISTA, '2027-01-09').versao).toBe('2026-12-10');
    expect(versaoEmVigor(LISTA, '2027-01-28').versao).toBe('2026-12-29');
  });

  it('situação e futuras', () => {
    expect(situacaoDaVersao(LISTA, '2026-12-29', '2027-01-10')).toBe('futura');
    expect(situacaoDaVersao(LISTA, '2026-11-09', '2027-01-10')).toBe('anterior');
    expect(situacaoDaVersao(LISTA, '2026-12-10', '2027-01-10')).toBe('em_vigor');
    expect(versoesFuturas(LISTA, '2026-12-30').map((v) => v.versao)).toEqual(['2026-12-10', '2026-12-29']);
    expect(() => situacaoDaVersao(LISTA, '2020-01-01', '2027-01-10')).toThrow();
  });

  it('o dia vira à meia-noite de Brasília', () => {
    expect(diaEmBrasilia(new Date('2027-01-09T02:59:00Z'))).toBe('2027-01-08');
    expect(diaEmBrasilia(new Date('2027-01-09T03:00:00Z'))).toBe('2027-01-09');
  });

  it('datas escritas', () => {
    expect(dataNumerica('2027-01-09')).toBe('09/01/2027');
    expect(dataPorExtenso('2026-12-10')).toBe('10 de dezembro de 2026');
    expect(dataPorExtenso('2026-11-09')).toBe('9 de novembro de 2026');
    expect(diaAnterior('2027-01-09')).toBe('2027-01-08');
    expect(diaAnterior('2027-03-01')).toBe('2027-02-28');
  });
});
