import { describe, expect, it } from 'vitest';
import { caminhoLimpo } from './caminhoLimpo';

describe('caminhoLimpo', () => {
  it('fica só com o caminho, sem busca nem âncora', () => {
    expect(caminhoLimpo('https://www.convoflow.com.br/definir-senha#access_token=eyJabc.def&type=invite')).toBe('/definir-senha');
    expect(caminhoLimpo('https://www.convoflow.com.br/auth/callback?code=abc123&next=/dashboard')).toBe('/auth/callback');
    expect(caminhoLimpo('/dashboard/help#page:conversations')).toBe('/dashboard/help');
  });

  it('troca email, id, telefone e chave por marcador', () => {
    expect(caminhoLimpo('/convite/pessoa@exemplo.com.br')).toBe('/convite/:email');
    expect(caminhoLimpo('/convite/pessoa%40exemplo.com.br')).toBe('/convite/:email');
    expect(caminhoLimpo('/dashboard/contacts/aaaaaaaa-0000-4000-8000-000000000001')).toBe('/dashboard/contacts/:id');
    expect(caminhoLimpo('/c/5511999990801')).toBe('/c/:numero');
    expect(caminhoLimpo('/r/sb_publishable_FAKE')).toBe('/r/:codigo');
    expect(caminhoLimpo('/t/AbCdEfGhIjKlMnOpQrStUvWxYz0123')).toBe('/t/:codigo');
  });

  it('mantém o caminho comum como está', () => {
    expect(caminhoLimpo('/dashboard/conversations')).toBe('/dashboard/conversations');
    expect(caminhoLimpo('/dashboard/settings')).toBe('/dashboard/settings');
  });

  it('aguenta vazio e endereço estranho', () => {
    expect(caminhoLimpo('')).toBe('/');
    expect(caminhoLimpo(undefined)).toBe('/');
    expect(caminhoLimpo('/a'.repeat(200)).length).toBeLessThanOrEqual(201);
  });
});
