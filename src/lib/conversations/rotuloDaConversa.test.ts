import { describe, expect, it } from 'vitest';
import { rotuloDaConversa } from './rotuloDaConversa';

describe('rótulo do item da lista de Conversas (leitor de tela)', () => {
  it('nome, não lidas e última mensagem', () => {
    expect(rotuloDaConversa({ contact_name: 'Ana Teste', unread_count: 3, last_message: 'Oi, tudo bem?' })).toBe(
      'Ana Teste, 3 mensagens não lidas, última mensagem: Oi, tudo bem?',
    );
  });
  it('singular e sem não lidas', () => {
    expect(rotuloDaConversa({ contact_name: 'Ana Teste', unread_count: 1 })).toBe('Ana Teste, 1 mensagem não lida');
    expect(rotuloDaConversa({ contact_name: 'Ana Teste', unread_count: 0, last_message: 'ok' })).toBe(
      'Ana Teste, última mensagem: ok',
    );
  });
  it('mensagem longa vira curta, com reticências', () => {
    const r = rotuloDaConversa({ contact_name: 'Ana Teste', last_message: 'a'.repeat(200) });
    expect(r.length).toBeLessThan(120);
    expect(r.endsWith('…')).toBe(true);
  });
  it('sem nome, grupo e aberta', () => {
    expect(rotuloDaConversa({ contact_name: '  ' })).toBe('Contato sem nome');
    expect(rotuloDaConversa({ contact_name: 'Família', is_group: true }, { selecionada: true })).toBe(
      'Grupo Família, aberta agora',
    );
  });
});
