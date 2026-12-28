import { describe, it, expect } from 'vitest';
import { shouldRetry } from './queryClient';

/**
 * Quando uma leitura tenta de novo sozinha (checkup 2026-12, painel do
 * Superadmin): recusa por permissão do banco nunca, porque a resposta seria a
 * mesma e a tela ficaria uns 7 segundos carregando.
 */
describe('shouldRetry', () => {
  it('recusa por permissão do banco (42501) não tenta de novo', () => {
    expect(shouldRetry(0, { code: '42501', message: 'Você não tem acesso a esta Loja.' })).toBe(false);
  });

  it('erro passageiro do banco tenta até 3 vezes', () => {
    expect(shouldRetry(0, { code: '57014', message: 'canceling statement due to statement timeout' })).toBe(true);
    expect(shouldRetry(2, { code: '57014' })).toBe(true);
    expect(shouldRetry(3, { code: '57014' })).toBe(false);
  });

  it('erro 4xx com status não tenta de novo; 429 tenta menos', () => {
    expect(shouldRetry(0, { status: 403 })).toBe(false);
    expect(shouldRetry(1, { status: 429 })).toBe(true);
    expect(shouldRetry(2, { status: 429 })).toBe(false);
  });
});
