/**
 * Política de scripts (CSP) em modo relatório (S05, checkup 2026-12).
 * Fonte legível: src/lib/security/politicaDeScripts.ts; cabeçalho: vercel.json.
 * Relatórios: supabase/functions/_shared/erros-do-site.ts (normalizarRelatorioCsp).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ENDERECO_DOS_RELATORIOS, montarPolitica } from './politicaDeScripts';
import {
  ACAO_CSP,
  MAXIMO_DE_REGISTROS,
  normalizarLote,
  normalizarRelatorioCsp,
  origemBloqueada,
} from '../../../supabase/functions/_shared/erros-do-site.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const VERCEL = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8')) as {
  rewrites: Array<{ source: string; destination: string; has?: unknown }>;
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};

const cabecalhos = VERCEL.headers.find((h) => h.source === '/(.*)')!.headers;

describe('vercel.json', () => {
  it('manda a política em modo relatório, igual à fonte', () => {
    const csp = cabecalhos.find((h) => h.key === 'Content-Security-Policy-Report-Only');
    expect(csp?.value).toBe(montarPolitica());
  });

  it('não bloqueia nada: não existe Content-Security-Policy de verdade', () => {
    expect(cabecalhos.some((h) => h.key.toLowerCase() === 'content-security-policy')).toBe(false);
  });

  it('os relatórios vão para /api/csp, que leva à função erros-do-site com ?csp=1', () => {
    expect(montarPolitica()).toContain(`report-uri ${ENDERECO_DOS_RELATORIOS}`);
    const i = VERCEL.rewrites.findIndex((r) => r.source === '/api/csp');
    expect(i).toBeGreaterThanOrEqual(0);
    expect(VERCEL.rewrites[i]?.destination).toMatch(/\/functions\/v1\/erros-do-site\?csp=1$/);
    // Antes da regra geral de /api, senão ela engole o pedido.
    expect(i).toBeLessThan(VERCEL.rewrites.findIndex((r) => r.source === '/api/(.*)'));
  });

  it('a política fecha o que importa', () => {
    const p = montarPolitica();
    expect(p).toContain("object-src 'none'");
    expect(p).toContain("base-uri 'self'");
    expect(p).toContain("frame-ancestors 'self'");
    expect(p).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(p).not.toMatch(/script-src[^;]*'unsafe-eval'/);
    expect(p).not.toMatch(/script-src[^;]*\s\*/);
  });

  it('cada script de fora que o site carrega está na lista', () => {
    const script = montarPolitica().split('; ').find((d) => d.startsWith('script-src '))!;
    const fontes = ['src/components/signup/TurnstileWidget.tsx', 'src/hooks/useMetaEmbeddedSignup.tsx', 'src/lib/rewardful.ts'];
    for (const f of fontes) {
      const codigo = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const m = /src\s*=\s*['"`](https:\/\/[^/'"`]+)/.exec(codigo) ?? /['"`](https:\/\/[^/'"`]+)\/[^'"`]*\.js/.exec(codigo);
      expect(m, f).not.toBeNull();
      expect(script, f).toContain(m![1]);
    }
  });
});

describe('relatório de CSP: o que sai', () => {
  it('formato report-uri: diretiva, origem e caminho limpo, nada mais', () => {
    const r = normalizarRelatorioCsp({
      'csp-report': {
        'document-uri': 'https://www.convoflow.com.br/definir-senha?token_hash=abc123#x',
        referrer: 'https://www.convoflow.com.br/auth?email=fulano@exemplo.com.br',
        'violated-directive': 'script-src-elem',
        'effective-directive': 'script-src-elem',
        'original-policy': "default-src 'self'",
        disposition: 'report',
        'blocked-uri': 'https://intruso.example/caminho/segredo.js?u=fulano@exemplo.com.br',
        'script-sample': 'alert(1)',
        'source-file': 'https://www.convoflow.com.br/assets/x.js',
        'line-number': 10,
      },
    });
    expect(r).toEqual([
      {
        nivel: 'warn',
        categoria: 'security',
        mensagem: 'CSP: script-src-elem bloquearia https://intruso.example',
        erro_nome: 'csp',
        erro_mensagem: null,
        componente: 'script-src-elem',
        acao: ACAO_CSP,
        caminho: '/definir-senha',
      },
    ]);
    const texto = JSON.stringify(r);
    for (const proibido of ['fulano', 'token_hash', 'abc123', 'segredo', 'alert', 'assets/x.js', "default-src"]) {
      expect(texto).not.toContain(proibido);
    }
  });

  it('formato Reporting API, com repetidos e limite por pedido', () => {
    const um = (i: number) => ({
      type: 'csp-violation',
      url: 'https://www.convoflow.com.br/dashboard',
      body: { documentURL: 'https://www.convoflow.com.br/dashboard', effectiveDirective: 'connect-src', blockedURL: `https://api${i}.example/x`, disposition: 'report' },
    });
    const r = normalizarRelatorioCsp([um(1), um(1), um(2), ...Array.from({ length: 20 }, (_, i) => um(i + 3))]);
    expect(r).toHaveLength(MAXIMO_DE_REGISTROS);
    expect(r[0]?.mensagem).toBe('CSP: connect-src bloquearia https://api1.example');
    expect(r[1]?.mensagem).toBe('CSP: connect-src bloquearia https://api2.example');
  });

  it('extensão do navegador e modo de bloqueio ficam de fora', () => {
    expect(normalizarRelatorioCsp({ 'csp-report': { 'blocked-uri': 'chrome-extension://abc/x.js', 'effective-directive': 'script-src' } })).toEqual([]);
    expect(normalizarRelatorioCsp({ 'csp-report': { 'blocked-uri': 'moz-extension://abc', 'effective-directive': 'script-src' } })).toEqual([]);
    expect(normalizarRelatorioCsp({ 'csp-report': { 'blocked-uri': 'https://x.example', 'effective-directive': 'script-src', disposition: 'enforce' } })).toEqual([]);
  });

  it.each([
    ['inline', 'inline'],
    ['eval', 'eval'],
    ['data', 'data'],
    ['blob:', 'blob'],
    ['', 'inline'],
    ['wss://pqjkuwyshybxldzpfbbs.supabase.co/realtime/v1?apikey=sb_publishable_x', 'wss://pqjkuwyshybxldzpfbbs.supabase.co'],
    ['isto não é endereço', 'desconhecido'],
  ])('origemBloqueada(%j) = %j', (entrada, saida) => {
    expect(origemBloqueada(entrada)).toBe(saida);
  });

  it('corpo fora do formato vira lista vazia', () => {
    expect(normalizarRelatorioCsp(null)).toEqual([]);
    expect(normalizarRelatorioCsp('texto')).toEqual([]);
    expect(normalizarRelatorioCsp({ registros: [] })).toEqual([]);
    expect(normalizarRelatorioCsp([{ type: 'deprecation', body: {} }])).toEqual([]);
  });

  it('o caminho comum do site não aceita registro marcado como CSP', () => {
    const r = normalizarLote({
      registros: [
        { nivel: 'warn', categoria: 'security', mensagem: 'CSP: falso', acao: 'csp', caminho: '/' },
        { nivel: 'error', categoria: 'ui', mensagem: 'quebrou', caminho: '/' },
      ],
    });
    expect(r.map((x) => x.mensagem)).toEqual(['quebrou']);
  });
});
