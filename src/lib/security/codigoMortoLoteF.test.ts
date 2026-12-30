/**
 * Código sem uso que saiu no lote F do checkup 2026-12 e não deve voltar.
 *
 * 1. src/lib/sentry.ts: ninguém chamava initSentry e o pacote do Sentry nunca
 *    foi instalado; o ErrorBoundary passou a registrar pelo logger (função e
 *    tabela nossas, S11 passo 2). Um serviço de erros de fora seria um
 *    fornecedor novo, e a Política de Privacidade teria de mudar junto.
 * 2. useContacts().deleteContact: ninguém chamava. Contato se exclui só pelo
 *    "Excluir" de Contatos, com a capacidade contacts.delete (C20).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function arquivos(pasta: string): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(pasta, e.name);
    if (e.isDirectory()) return arquivos(p);
    return /\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe('código morto do lote F', () => {
  it('erros do site não vão para serviço de fora (nada de Sentry)', () => {
    expect(fs.existsSync(path.join(ROOT, 'src', 'lib', 'sentry.ts'))).toBe(false);
    const pacote = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const dependencias = Object.keys({ ...pacote.dependencies, ...pacote.devDependencies });
    expect(dependencias.filter((d) => /sentry/i.test(d))).toEqual([]);
    const achados = arquivos(path.join(ROOT, 'src'))
      .filter((f) => !f.endsWith('codigoMortoLoteF.test.ts'))
      .filter((f) => /from ['"](?:@sentry\/|@\/lib\/sentry|\.\.?\/(?:.*\/)?sentry)['"]/.test(fs.readFileSync(f, 'utf8')));
    expect(achados.map((f) => path.relative(ROOT, f))).toEqual([]);
  });

  it('useContacts não exclui contato', () => {
    const fonte = fs.readFileSync(path.join(ROOT, 'src', 'hooks', 'useContacts.tsx'), 'utf8');
    expect(fonte).not.toMatch(/deleteContact/);
    expect(fonte).not.toMatch(/\.delete\(\)/);
  });
});
