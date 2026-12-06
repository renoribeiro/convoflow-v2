/**
 * Faxina dos erros, lote 11: as expressões regulares que tinham barra inútil
 * (lint `no-useless-escape`). Um teste por expressão, escrito ANTES de tirar
 * a barra e rodado de novo DEPOIS, com o mesmo resultado. (Os casos de
 * src/lib/validation.ts saíram com o arquivo, apagado em 05/12/2026 por não
 * ter uso no site.) A prova completa
 * (todo caractere Unicode, toda dupla ASCII e 300 mil textos aleatórios,
 * antiga contra nova) está descrita em docs/FAXINA_ERROS.md.
 */
import { describe, it, expect, vi } from 'vitest';

// _shared/validation.ts lê Deno.env ao carregar; aqui não há Deno.
vi.hoisted(() => {
  (globalThis as { Deno?: unknown }).Deno ??= { env: { get: () => undefined } };
});

import { CommonSchemas } from '@/lib/validations/common';

describe('expressões regulares sem barra inútil (mesmo comportamento)', () => {
  it('common.ts name: mesma regra; o \\- tem de ficar', () => {
    expect(CommonSchemas.name.safeParse('Ana-Maria São João Jr.').success).toBe(true);
    expect(CommonSchemas.name.safeParse('Ana_Maria').success).toBe(false);
    // Sem a barra antes do hífen, "\s-." vira um intervalo que começa numa
    // classe, e com a marca u isso é erro de sintaxe.
    // (Montada em partes porque é inválida de propósito.)
    const semABarra = ['^[\\p{L}\\p{N}\\s', '-.]+$'].join('');
    expect(() => new RegExp(semABarra, 'u')).toThrow(SyntaxError);
  });

  it('common.ts name: a expressão antiga (com \\.) e a nova aceitam exatamente o mesmo', () => {
    // A antiga montada como texto, para o lint não reclamar dela aqui.
    const antiga = new RegExp('^[\\p{L}\\p{N}\\s\\-\\.]+$', 'u');
    const aceita = (t: string) => CommonSchemas.name.safeParse(t).success;
    // Todo caractere Unicode, um por vez.
    for (let cp = 0; cp <= 0x10ffff; cp++) {
      if (cp >= 0xd800 && cp <= 0xdfff) continue;
      const c = String.fromCodePoint(cp);
      if (antiga.test(c) !== aceita(c)) throw new Error(`diferença no U+${cp.toString(16)}`);
    }
    // Toda dupla de caracteres ASCII visíveis e espaço.
    for (let a = 32; a < 127; a++) {
      for (let b = 32; b < 127; b++) {
        const t = String.fromCharCode(a, b);
        if (antiga.test(t) !== aceita(t)) throw new Error(`diferença em ${JSON.stringify(t)}`);
      }
    }
    expect(aceita('a.b')).toBe(true);
    expect(aceita('.')).toBe(true);
    expect(aceita('a\nb')).toBe(true); // \s inclui quebra de linha, como antes
  }, 60_000);

  it('_shared/validation.ts validatePhoneNumber: tira parênteses e hífen', async () => {
    // Import por caminho em variável: o arquivo é do servidor (Deno) e não deve
    // entrar na checagem de tipos do site.
    const caminho = '../../supabase/functions/_shared/validation';
    const { validatePhoneNumber } = await import(/* @vite-ignore */ caminho);
    expect(validatePhoneNumber('(11) 99999-9999')).toMatchObject({ success: true, data: '11999999999' });
    expect(validatePhoneNumber('11.99999.9999').success).toBe(false);
  });
});
