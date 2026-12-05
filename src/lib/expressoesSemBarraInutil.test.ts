/**
 * Faxina dos erros, lote 11: as expressões regulares que tinham barra inútil
 * (lint `no-useless-escape`). Um teste por expressão, escrito ANTES de tirar
 * a barra e rodado de novo DEPOIS, com o mesmo resultado. A prova completa
 * (todo caractere Unicode, toda dupla ASCII e 300 mil textos aleatórios,
 * antiga contra nova) está descrita em docs/FAXINA_ERROS.md.
 */
import { describe, it, expect, vi } from 'vitest';

// _shared/validation.ts lê Deno.env ao carregar; aqui não há Deno.
vi.hoisted(() => {
  (globalThis as { Deno?: unknown }).Deno ??= { env: { get: () => undefined } };
});

import {
  ValidationSchemas,
  HtmlSanitizer,
  SqlSanitizer,
  InputSanitizer,
} from '@/lib/validation';
import { CommonSchemas } from '@/lib/validations/common';

describe('expressões regulares sem barra inútil (mesmo comportamento)', () => {
  it('validation.ts apiKey: letras, números, sublinhado, hífen e ponto', () => {
    expect(ValidationSchemas.apiKey.safeParse('abc_DEF-123.456').success).toBe(true);
    expect(ValidationSchemas.apiKey.safeParse('abc_DEF-123/456').success).toBe(false);
    expect(ValidationSchemas.apiKey.safeParse('abc_DEF-123 456').success).toBe(false);
  });

  it('validation.ts instanceName: letras, números, sublinhado e hífen', () => {
    expect(ValidationSchemas.instanceName.safeParse('loja_centro-2').success).toBe(true);
    expect(ValidationSchemas.instanceName.safeParse('loja.centro').success).toBe(false);
  });

  it('validation.ts contactName: letras de qualquer língua, números, espaço, hífen e ponto', () => {
    expect(ValidationSchemas.contactName.safeParse('Ana-Maria São João Jr.').success).toBe(true);
    expect(ValidationSchemas.contactName.safeParse('Ana@Maria').success).toBe(false);
  });

  it('common.ts name: mesma regra; o \\- tem de ficar', () => {
    expect(CommonSchemas.name.safeParse('Ana-Maria São João Jr.').success).toBe(true);
    expect(CommonSchemas.name.safeParse('Ana_Maria').success).toBe(false);
    // Sem a barra antes do hífen, "\s-." vira um intervalo que começa numa
    // classe, e com a marca u isso é erro de sintaxe.
    // (Montada em partes porque é inválida de propósito.)
    const semABarra = ['^[\\p{L}\\p{N}\\s', '-.]+$'].join('');
    expect(() => new RegExp(semABarra, 'u')).toThrow(SyntaxError);
  });

  it('validation.ts HtmlSanitizer: tira as marcas HTML', () => {
    // O "\b" dessa expressão está num texto (template) e vira o caractere de
    // retrocesso, então até as marcas da lista saem. Comportamento antigo, mantido.
    expect(HtmlSanitizer.sanitize('<div>oi</div>')).toBe('oi');
    expect(HtmlSanitizer.sanitize('<b>oi</b>')).toBe('oi');
  });

  it('validation.ts SqlSanitizer: dois hífens seguidos contam, um só não', () => {
    expect(SqlSanitizer.containsSqlInjection('nome composto')).toBe(false);
    expect(SqlSanitizer.containsSqlInjection('nome-composto')).toBe(false);
    expect(SqlSanitizer.containsSqlInjection('x -- y')).toBe(true);
  });

  it('validation.ts sanitizeEmail: fica só o que vale num e-mail, hífen incluído', () => {
    expect(InputSanitizer.sanitizeEmail(' Ana-Maria+x@Exemplo.com.br ')).toBe('ana-mariax@exemplo.com.br');
  });

  it('_shared/validation.ts validatePhoneNumber: tira parênteses e hífen', async () => {
    // Import por caminho em variável: o arquivo é do servidor (Deno) e não deve
    // entrar na checagem de tipos do site.
    const caminho = '../../supabase/functions/_shared/validation';
    const { validatePhoneNumber } = await import(/* @vite-ignore */ caminho);
    expect(validatePhoneNumber('(11) 99999-9999')).toMatchObject({ success: true, data: '11999999999' });
    expect(validatePhoneNumber('11.99999.9999').success).toBe(false);
  });
});
