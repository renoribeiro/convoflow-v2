/**
 * O nome do cache que o AuthContext apaga ao sair tem de ser o mesmo da regra
 * do service worker em vite.config.ts. Se a regra trocar de nome e este não,
 * a limpeza passa a apagar um cache que não existe, em silêncio.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CACHE_DAS_RESPOSTAS, BANCO_DO_PRAZO_DAS_COPIAS } from './copiasDoServidor';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const cfg = fs.readFileSync(path.join(RAIZ, 'vite.config.ts'), 'utf8');

describe('copiasDoServidor: paridade com vite.config.ts', () => {
  it('o cache apagado é o da regra que guarda as respostas do REST e do Storage', () => {
    const ini = cfg.indexOf('urlPattern: /^https:\\/\\/.*\\.supabase\\.co\\/(rest|storage)\\/.*/i');
    expect(ini).toBeGreaterThan(0);
    const regra = cfg.slice(ini, cfg.indexOf('urlPattern:', ini + 10));
    expect(regra).toContain(`cacheName: '${CACHE_DAS_RESPOSTAS}'`);
  });

  it('nenhuma outra regra de cache com dado do servidor fica para trás', () => {
    const nomes = [...cfg.matchAll(/cacheName: '([^']+)'/g)].map((m) => m[1]);
    // images-cache e fonts-cache guardam só arquivos do próprio site (logo, ícones, fontes).
    expect(nomes.sort()).toEqual(['fonts-cache', 'images-cache', CACHE_DAS_RESPOSTAS].sort());
  });

  it('o banco de prazos apagado é o do Workbox (ExpirationPlugin)', () => {
    expect(BANCO_DO_PRAZO_DAS_COPIAS).toBe('workbox-expiration');
    expect(cfg).toContain('expiration: {');
  });
});
