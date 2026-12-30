import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

// Faxina do evolution-webhook (checkup 2026-12, pacote final, D1a).
// Lê o código da função: o que está aqui não pode voltar sem alguém ver.
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const fonte = fs.readFileSync(
  path.join(RAIZ, 'supabase', 'functions', 'evolution-webhook', 'index.ts'),
  'utf8',
);
// Sem comentários, para um comentário que cita o nome não contar como chamada.
const codigo = fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('evolution-webhook: faxina', () => {
  it('não chama a função antiga handle_evolution_webhook (dava 23502 a cada chamada)', () => {
    expect(codigo).not.toMatch(/handle_evolution_webhook/);
  });

  it('importa o supabase-js com a versão inteira, nunca "@2" solto', () => {
    const versoes = [...fonte.matchAll(/@supabase\/supabase-js@([^'"\s]+)['"]/g)].map((m) => m[1]);
    expect(versoes.length).toBeGreaterThan(0);
    for (const v of versoes) expect(v).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('número desconhecido e chave errada recebem a mesma resposta 401 (S21)', () => {
    expect(codigo).not.toMatch(/Instance not found/);
    const recusas = codigo.match(/status:\s*401/g) ?? [];
    expect(recusas.length).toBe(1);
  });

  it('o texto da mensagem não vai no filtro da consulta (fica fora da URL do log)', () => {
    expect(codigo).not.toMatch(/\.eq\(\s*['"]content['"]/);
  });
});
