/**
 * As três páginas legais vêm sempre do servidor (checkup, frente C3).
 *
 * Com o service worker, um link aberto de fora (o email do aviso dos Termos)
 * recebia o index.html guardado e mostrava a versão antiga por 20 s a mais de
 * 1 min, até o service worker novo terminar de instalar. A denylist tira essas
 * três rotas da rota de navegação do Workbox, que compara caminho + busca
 * (NavigationRoute: `url.pathname + url.search`): por isso o padrão não pode
 * terminar em `$` nem em `(\/|$)`, senão `?versao=` escapa.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const cfg = fs.readFileSync(path.join(RAIZ, 'vite.config.ts'), 'utf8');

function denylist(): RegExp[] {
  const m = cfg.match(/navigateFallbackDenylist:\s*\[([^\]]*)\]/);
  expect(m, 'navigateFallbackDenylist em vite.config.ts').not.toBeNull();
  return [...(m?.[1] ?? '').matchAll(/\/((?:\\\/|[^/])+)\/([a-z]*)/g)].map((x) => new RegExp(x[1] ?? '', x[2]));
}
const foraDoCache = (caminhoEBusca: string) => denylist().some((r) => r.test(caminhoEBusca));

describe('service worker: páginas legais do servidor', () => {
  it.each([
    '/terms-of-service',
    '/privacy-policy',
    '/exclusao-de-dados',
    '/terms-of-service?versao=2026-12-29',
    '/privacy-policy?versao=2026-12-29',
    '/exclusao-de-dados?versao=2026-12-29',
    '/privacy-policy/',
  ])('%s vem do servidor', (url) => {
    expect(foraDoCache(url)).toBe(true);
  });

  it.each(['/', '/dashboard', '/dashboard/conversations', '/auth', '/login', '/cadastro', '/?ref=privacy-policy'])(
    '%s continua no cache (abre sem rede)',
    (url) => {
      expect(foraDoCache(url)).toBe(false);
    },
  );

  it('a denylist fica dentro do workbox, junto da rota de navegação', () => {
    const ini = cfg.indexOf('workbox: {');
    expect(ini).toBeGreaterThan(0);
    expect(cfg.indexOf('navigateFallbackDenylist')).toBeGreaterThan(ini);
  });
});
