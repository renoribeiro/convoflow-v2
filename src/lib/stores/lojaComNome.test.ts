import { describe, expect, it } from 'vitest';
import { lojaComNome } from './lojaComNome';

/** Os mesmos casos estão em docs/teste_agente_ia_ajustes.sql (public.loja_com_nome). */
const CASOS_DA_LOJA: ReadonlyArray<[string | null, string]> = [
  ['Centro', 'Loja Centro'],
  ['Loja Centro', 'Loja Centro'],
  ['loja centro', 'loja centro'],
  ['LOJAS Bia', 'LOJAS Bia'],
  ['Lojas Exemplo', 'Lojas Exemplo'],
  ['Lojinha da Bia', 'Loja Lojinha da Bia'],
  ['Lojão Exemplo', 'Loja Lojão Exemplo'],
  ['  Centro   Sul ', 'Loja Centro Sul'],
  ['Loja', 'Loja'],
  ['', 'Loja'],
  ['   ', 'Loja'],
  [null, 'Loja'],
];

describe('lojaComNome', () => {
  it.each(CASOS_DA_LOJA)('%j → %j', (nome, esperado) => {
    expect(lojaComNome(nome)).toBe(esperado);
  });
});
