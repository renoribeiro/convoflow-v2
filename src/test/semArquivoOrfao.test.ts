import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

// Código sem uso (checkup 2026-12, T43 e C50; pacote final, D1b).
// Todo arquivo de src/ tem de ser alcançável pelo site (src/main.tsx) ou por
// uma função do servidor (supabase/functions importa alguns de src/lib).
// Arquivo que só um teste importa também conta como órfão: o teste prova uma
// tela que ninguém vê.
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(RAIZ, 'src');
const FUNCOES = path.join(RAIZ, 'supabase', 'functions');

// Fora da regra, cada um com o motivo.
const LIBERADOS: { padrao: RegExp; motivo: string }[] = [
  { padrao: /^src\/components\/ui\//, motivo: 'componentes do shadcn: saem do CLI (components.json), não se editam à mão' },
  { padrao: /\.d\.ts$/, motivo: 'só tipos' },
  { padrao: /^src\/lib\/validations\//, motivo: 'scripts/security-check.cjs exige src/lib/validations/index.ts' },
  { padrao: /^src\/lib\/security\/politicaDeScripts\.ts$/, motivo: 'fonte legível do cabeçalho CSP do vercel.json (S05); o teste dele confere que os dois dizem o mesmo' },
  { padrao: /^src\/lib\/help\/cobertura\.ts$/, motivo: 'matriz de cobertura da ajuda, lida pelo teste' },
  { padrao: /^src\/lib\/nfse\/fixturesNfse\.ts$/, motivo: 'dados inventados dos testes da nota fiscal' },
  { padrao: /^src\/lib\/whatsapp\/formatacao\.casos\.ts$/, motivo: 'casos compartilhados pelos testes da formatação' },
];

const ehTeste = (rel: string) => /\.(test|spec)\.(tsx?|jsx?)$/.test(rel) || rel.startsWith('src/test/');
const rel = (f: string) => path.relative(RAIZ, f).split(path.sep).join('/');

function listar(dir: string, saida: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) listar(p, saida);
    else if (/\.(tsx?|jsx?|mjs)$/.test(e.name)) saida.push(path.normalize(p));
  }
  return saida;
}

const IMPORT =
  /(?:import|export)\s+(?:type\s+)?(?:[^'"`;]*?\sfrom\s+)?['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g;
const EXTENSOES = ['', '.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.tsx', '/index.js'];

function resolver(de: string, alvo: string): string | null {
  let base: string;
  if (alvo.startsWith('@/')) base = path.join(SRC, alvo.slice(2));
  else if (alvo.startsWith('.')) base = path.resolve(path.dirname(de), alvo);
  else return null;
  for (const x of EXTENSOES) {
    const c = path.normalize(base + x);
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

function arestas(arquivo: string): string[] {
  const texto = fs.readFileSync(arquivo, 'utf8');
  const saida: string[] = [];
  for (const m of texto.matchAll(IMPORT)) {
    const r = resolver(arquivo, m[1] ?? m[2] ?? '');
    if (r) saida.push(r);
  }
  return saida;
}

function alcancaveis(inicio: string[]): Set<string> {
  const visto = new Set<string>();
  const pilha = [...inicio];
  while (pilha.length) {
    const f = pilha.pop() as string;
    if (visto.has(f)) continue;
    visto.add(f);
    for (const n of arestas(f)) pilha.push(n);
  }
  return visto;
}

describe('src/ sem arquivo órfão', () => {
  it('todo arquivo de src/ é usado pelo site ou por uma função do servidor', () => {
    const doSrc = listar(SRC);
    const entradas = [path.normalize(path.join(SRC, 'main.tsx'))];
    // O que as funções do servidor importam de src/ (ex.: src/lib/meta/versoes.ts).
    for (const f of listar(FUNCOES)) for (const n of arestas(f)) if (n.startsWith(SRC)) entradas.push(n);
    const usados = alcancaveis(entradas);

    const orfaos = doSrc
      .map(rel)
      .filter((r) => !ehTeste(r))
      .filter((r) => !usados.has(path.normalize(path.join(RAIZ, r))))
      .filter((r) => !LIBERADOS.some((l) => l.padrao.test(r)));
    expect(orfaos).toEqual([]);
  });
});

describe('variáveis do site sem uso', () => {
  it('env.ts não lê TRACKING_DOMAIN nem STRIPE_PAYMENT_LINK (nenhuma tela usa)', () => {
    const envTs = fs.readFileSync(path.join(SRC, 'lib', 'env.ts'), 'utf8');
    expect(envTs).not.toMatch(/TRACKING_DOMAIN|STRIPE_PAYMENT_LINK/);
  });
});
