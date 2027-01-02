/**
 * F7: o manifesto do app instalado servido por domínio (api/manifesto).
 * A marca A nunca no domínio da B, nunca o ConvoFlow no domínio da Revenda,
 * o domínio do ConvoFlow igual ao build, e o ícone com o tamanho de verdade.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  ENDERECO_DO_MANIFESTO,
  MANIFESTO_CONVOFLOW,
  responderManifesto,
  tamanhoDaImagem,
  urlDoIcone,
  type DependenciasDoManifesto,
  type MarcaDoManifesto,
} from './manifesto';

const SUPA = 'https://projeto-teste.supabase.co';
const R_ALFA = 'acacacac-0000-4000-8000-000000000001';
const R_BETA = 'acacacac-0000-4000-8000-000000000002';
const ALFA: MarcaDoManifesto = { nome: 'Alfa Atende', icone_path: `${R_ALFA}/icone.png`, cor_primaria: '#1d4ed8', cor_secundaria: '#f59e0b' };
const BETA: MarcaDoManifesto = { nome: 'Beta Conecta', icone_path: `${R_BETA}/icone.webp`, cor_primaria: '#0f766e', cor_secundaria: '#ea580c' };
const MARCAS: Record<string, MarcaDoManifesto> = {
  'revenda-alfa-teste.vercel.app': ALFA,
  'revenda-beta-teste.vercel.app': BETA,
};

/** Cabeçalho de PNG com largura e altura. */
function png(l: number, a: number): Uint8Array {
  const b = new Uint8Array(24);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  b.set([l >>> 24, (l >>> 16) & 255, (l >>> 8) & 255, l & 255, a >>> 24, (a >>> 16) & 255, (a >>> 8) & 255, a & 255], 16);
  return b;
}
/** Cabeçalho de WEBP estendido (VP8X). */
function webp(l: number, a: number): Uint8Array {
  const b = new Uint8Array(30);
  b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58]);
  const w = l - 1;
  const h = a - 1;
  b.set([w & 255, (w >> 8) & 255, (w >> 16) & 255, h & 255, (h >> 8) & 255, (h >> 16) & 255], 24);
  return b;
}

function deps(over: Partial<DependenciasDoManifesto> = {}) {
  return {
    supabaseUrl: SUPA,
    buscarMarca: vi.fn(async (d: string) => MARCAS[d] ?? null),
    baixarIcone: vi.fn(async (url: string) => (url.endsWith('.png') ? png(512, 512) : webp(192, 192))),
    ...over,
  };
}

describe('qual manifesto cada domínio recebe', () => {
  it('domínio do ConvoFlow: o do build, sem perguntar ao banco', async () => {
    for (const host of ['convoflow.com.br', 'www.convoflow.com.br', 'convoflow-revenda-teste.vercel.app', 'localhost:8080', null]) {
      const d = deps();
      const r = await responderManifesto(host, d);
      expect(r.status).toBe(200);
      expect(JSON.parse(r.corpo)).toEqual(MANIFESTO_CONVOFLOW);
      expect(d.buscarMarca).not.toHaveBeenCalled();
    }
  });

  it('domínio da Alfa: nome, ícone (tamanho lido do arquivo) e cor da Alfa; nada da Beta nem do ConvoFlow', async () => {
    const d = deps();
    const r = await responderManifesto('Revenda-Alfa-Teste.vercel.app:443', d);
    expect(d.buscarMarca).toHaveBeenCalledWith('revenda-alfa-teste.vercel.app');
    const m = JSON.parse(r.corpo);
    expect(m).toMatchObject({ name: 'Alfa Atende', short_name: 'Alfa Atende', start_url: '/', scope: '/', display: 'standalone' });
    expect(m.icons).toEqual([{ src: `${SUPA}/storage/v1/object/public/marcas/${R_ALFA}/icone.png`, sizes: '512x512', type: 'image/png', purpose: 'any' }]);
    expect(m.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(r.corpo).not.toMatch(/Beta|ConvoFlow|pwa-|acacacac-0000-4000-8000-000000000002/);
    expect(r.cabecalhos.Vary).toBe('Host');
  });

  it('domínio da Beta: só a Beta', async () => {
    const r = await responderManifesto('revenda-beta-teste.vercel.app', deps());
    const m = JSON.parse(r.corpo);
    expect(m.name).toBe('Beta Conecta');
    expect(m.icons[0]).toMatchObject({ sizes: '192x192', type: 'image/webp' });
    expect(r.corpo).not.toMatch(/Alfa|ConvoFlow|pwa-/);
  });

  it('domínio desconhecido: ConvoFlow (como o site)', async () => {
    const r = await responderManifesto('qualquer.example.com', deps());
    expect(JSON.parse(r.corpo).short_name).toBe('ConvoFlow');
  });

  it('banco fora do ar num domínio de fora: 503, nunca o ConvoFlow', async () => {
    const r = await responderManifesto('revenda-alfa-teste.vercel.app', deps({ buscarMarca: vi.fn(async () => { throw new Error('fora'); }) }));
    expect(r.status).toBe(503);
    expect(r.corpo).not.toMatch(/ConvoFlow/);
    expect(r.cabecalhos['Cache-Control']).toBe('no-store');
  });

  it('marca sem ícone: sem ícones; ícone que não baixa: sem tamanho, nunca o do ConvoFlow', async () => {
    const semIcone = await responderManifesto('revenda-alfa-teste.vercel.app',
      deps({ buscarMarca: vi.fn(async () => ({ ...ALFA, icone_path: null })) }));
    expect(JSON.parse(semIcone.corpo).icons).toEqual([]);
    const falhou = await responderManifesto('revenda-alfa-teste.vercel.app', deps({ baixarIcone: vi.fn(async () => { throw new Error('x'); }) }));
    const icone = JSON.parse(falhou.corpo).icons[0];
    expect(icone.sizes).toBeUndefined();
    expect(icone.src).toContain(`${R_ALFA}/icone.png`);
  });

  it('nome longo: o nome curto cabe na tela inicial', async () => {
    const r = await responderManifesto('revenda-alfa-teste.vercel.app',
      deps({ buscarMarca: vi.fn(async () => ({ ...ALFA, nome: 'Alfa Atendimento Integrado' })) }));
    expect(JSON.parse(r.corpo).short_name.length).toBeLessThanOrEqual(12);
  });
});

describe('peças', () => {
  it('tamanho do ícone: PNG, WEBP, ICO e JPEG; lixo não', () => {
    expect(tamanhoDaImagem(png(256, 128))).toEqual({ largura: 256, altura: 128 });
    expect(tamanhoDaImagem(webp(512, 512))).toEqual({ largura: 512, altura: 512 });
    expect(tamanhoDaImagem(new Uint8Array([0, 0, 1, 0, 1, 0, 0, 0]))).toEqual({ largura: 256, altura: 256 });
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 200, 1, 44, 3, 1, 0, 0, 0, 0, 0, 0]);
    expect(tamanhoDaImagem(jpeg)).toEqual({ largura: 300, altura: 200 });
    expect(tamanhoDaImagem(new TextEncoder().encode('<svg>não é imagem aceita</svg>'))).toBeNull();
  });

  it('endereço do ícone: só caminho dentro da pasta de uma Revenda', () => {
    expect(urlDoIcone(SUPA, `${R_ALFA}/icone.png`)).toBe(`${SUPA}/storage/v1/object/public/marcas/${R_ALFA}/icone.png`);
    expect(urlDoIcone(SUPA, '../segredo.png')).toBeNull();
    expect(urlDoIcone(SUPA, `${R_ALFA}/../${R_BETA}/icone.png`)).toBeNull();
    expect(urlDoIcone(SUPA, 'https://outro.example/icone.png')).toBeNull();
  });

  it('a função do site escolhe a marca só pelo Host (nunca por parâmetro) e o build usa o mesmo manifesto do ConvoFlow', () => {
    const raiz = path.resolve(__dirname, '../../..');
    const api = readFileSync(path.join(raiz, 'api', 'manifesto.ts'), 'utf8');
    expect(api).toContain('req.headers.host');
    expect(api).not.toMatch(/req\.url|searchParams|query/);
    const vite = readFileSync(path.join(raiz, 'vite.config.ts'), 'utf8');
    expect(vite).toContain('manifest: { ...MANIFESTO_CONVOFLOW');
    expect(ENDERECO_DO_MANIFESTO).toBe('/api/manifesto');
  });
});
