/**
 * Mapa do site e prévia do link (checkup 2026-12, T42).
 *
 * - public/sitemap.xml lista só páginas públicas que existem em App.tsx, no
 *   endereço com www (o sem www redireciona); /cadastro e /api só enquanto as
 *   chaves deles estão ligadas, senão o endereço só leva a outra página.
 * - public/robots.txt aponta o mapa.
 * - og:image e twitter:image têm endereço completo: o WhatsApp, o Facebook e o
 *   X não montam a prévia com caminho relativo.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { API_ADDON_RELEASED, API_DOCS_PATH } from '@/lib/api/release';
import { PUBLIC_SIGNUP_ENABLED } from '@/lib/signup/chave';

const ler = (arquivo: string) => readFileSync(resolve(process.cwd(), arquivo), 'utf8');
const SITE = 'https://www.convoflow.com.br';

const sitemap = () => ler('public/sitemap.xml');
const enderecos = () => [...sitemap().matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1] ?? '');

describe('mapa do site', () => {
  it('lista as páginas públicas, todas com www', () => {
    const lista = enderecos();
    expect(lista.length).toBeGreaterThan(0);
    for (const url of lista) expect(url.startsWith(`${SITE}/`)).toBe(true);
    expect(lista).toContain(`${SITE}/`);
    expect(lista).toContain(`${SITE}/terms-of-service`);
    expect(lista).toContain(`${SITE}/privacy-policy`);
    expect(lista).toContain(`${SITE}/exclusao-de-dados`);
  });

  it('cada endereço é uma rota de App.tsx, fora do painel e do login', () => {
    const app = ler('src/App.tsx');
    for (const url of enderecos()) {
      const caminho = url.slice(SITE.length);
      expect(caminho.startsWith('/dashboard')).toBe(false);
      if (caminho === API_DOCS_PATH) {
        expect(app).toContain('path={API_DOCS_PATH}');
        continue;
      }
      expect(app).toContain(`path="${caminho}"`);
    }
  });

  it('/cadastro e /api só com a chave ligada', () => {
    const lista = enderecos();
    if (lista.includes(`${SITE}/cadastro`)) expect(PUBLIC_SIGNUP_ENABLED).toBe(true);
    if (lista.includes(`${SITE}${API_DOCS_PATH}`)) expect(API_ADDON_RELEASED).toBe(true);
  });

  it('o robots.txt aponta o mapa', () => {
    expect(ler('public/robots.txt')).toMatch(/^Sitemap: https:\/\/www\.convoflow\.com\.br\/sitemap\.xml$/m);
  });
});

describe('prévia do link', () => {
  it('og:image e twitter:image com endereço completo, com www', () => {
    const html = ler('index.html');
    expect(html).toContain(`<meta property="og:image" content="${SITE}/og-image.png" />`);
    expect(html).toContain(`<meta name="twitter:image" content="${SITE}/og-image.png" />`);
  });
});
