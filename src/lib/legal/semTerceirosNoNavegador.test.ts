/**
 * A fonte Inter é servida pelo próprio site desde 2026-12-22 (achado C07 do
 * checkup 2026-12): o navegador de quem abre o ConvoFlow não fala com o Google
 * Fonts. A Política de Privacidade conta com isso; se a fonte voltar a vir de
 * fora, a lista de quem recebe dados na Política tem de mudar junto.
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
    return /\.(tsx?|css|html)$/.test(e.name) ? [p] : [];
  });
}

describe('fonte sem Google Fonts', () => {
  it('nenhum arquivo do site chama fonts.googleapis.com ou fonts.gstatic.com', () => {
    const lista = [...arquivos(path.join(ROOT, 'src')), path.join(ROOT, 'index.html')].filter(
      (f) => !f.endsWith('semTerceirosNoNavegador.test.ts'),
    );
    const achados = lista.filter((f) => /fonts\.(googleapis|gstatic)\.com/.test(fs.readFileSync(f, 'utf8')));
    expect(achados.map((f) => path.relative(ROOT, f))).toEqual([]);
  });

  it('a Inter mora no site, com a licença junto', () => {
    const css = fs.readFileSync(path.join(ROOT, 'src', 'index.css'), 'utf8');
    const usados = [...css.matchAll(/url\('\.\/(assets\/fonts\/inter\/[^']+\.woff2)'\)/g)].map((m) => m[1]!);
    expect(usados.length).toBe(7);
    for (const u of usados) expect(fs.existsSync(path.join(ROOT, 'src', u))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'src', 'assets', 'fonts', 'inter', 'OFL.txt'))).toBe(true);
  });
});
