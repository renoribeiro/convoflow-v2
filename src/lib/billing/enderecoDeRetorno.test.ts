/**
 * Retorno do checkout só para o nosso endereço (S20, checkup 2026-12).
 * Fonte: supabase/functions/_shared/endereco-de-retorno.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ENDERECO_DO_SITE, enderecoDeRetorno } from '../../../supabase/functions/_shared/endereco-de-retorno';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FUNCAO = path.resolve(HERE, '..', '..', '..', 'supabase', 'functions', 'create-checkout-session', 'index.ts');

describe('enderecoDeRetorno', () => {
  it('aceita os dois endereços do site', () => {
    expect(enderecoDeRetorno('https://www.convoflow.com.br')).toBe('https://www.convoflow.com.br');
    expect(enderecoDeRetorno('https://convoflow.com.br')).toBe('https://convoflow.com.br');
    expect(enderecoDeRetorno('https://www.convoflow.com.br/')).toBe('https://www.convoflow.com.br');
  });

  it.each([
    'https://evil.example',
    'https://www.convoflow.com.br.evil.example',
    'http://www.convoflow.com.br',
    'https://convoflow.vercel.app',
    'http://localhost:8080',
    'null',
    '',
    null,
    undefined,
  ])('qualquer outra origem (%s) volta para o www', (origem) => {
    expect(enderecoDeRetorno(origem as string | null | undefined)).toBe(ENDERECO_DO_SITE);
  });

  it('create-checkout-session usa a regra e não lê mais a origem crua', () => {
    const codigo = fs.readFileSync(FUNCAO, 'utf8');
    expect(codigo).toMatch(/enderecoDeRetorno\(req\.headers\.get\("origin"\)\)/);
    expect(codigo).not.toMatch(/req\.headers\.get\("origin"\)\s*\|\|/);
    expect(codigo).not.toMatch(/Deno\.env\.get\("APP_URL"\)/);
  });
});
