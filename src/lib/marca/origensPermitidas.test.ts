/**
 * As origens permitidas do servidor (Revenda F2): uma lista só, com os
 * domínios de Revenda prontos lidos do banco
 * (supabase/functions/_shared/origens-permitidas.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  ORIGENS_DO_CONVOFLOW,
  criarOrigensPermitidas,
} from '../../../supabase/functions/_shared/origens-permitidas.ts';
import { resolveReturnTo } from '../../../supabase/functions/instagram-connect/logic.ts';

const AMBIENTE: Record<string, string> = {
  SUPABASE_URL: 'https://projeto-fake.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_FAKE',
  CORS_ALLOWED_ORIGIN: 'https://site-de-teste.example, https://outro-teste.example/',
};

function banco(listas: Array<string[] | Error>) {
  const pedidos: Array<{ url: string; apikey: string | null }> = [];
  let i = 0;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    pedidos.push({ url, apikey: new Headers(init.headers).get('apikey') });
    const r = listas[Math.min(i++, listas.length - 1)];
    if (r instanceof Error) throw r;
    return new Response(JSON.stringify(r), { status: 200 });
  }) as unknown as typeof fetch;
  return { pedidos, fetchImpl };
}

function origens(listas: Array<string[] | Error>, relogio = { t: 1_000_000 }) {
  const b = banco(listas);
  const o = criarOrigensPermitidas({ ambiente: (n) => AMBIENTE[n], fetchImpl: b.fetchImpl, agora: () => relogio.t });
  return { ...b, o, relogio };
}

describe('origens permitidas', () => {
  it('ConvoFlow, o segredo e localhost passam sem perguntar ao banco', async () => {
    const { o, pedidos } = origens([['https://app.alfa.example']]);
    for (const origem of [...ORIGENS_DO_CONVOFLOW, 'https://site-de-teste.example', 'https://outro-teste.example', 'http://localhost:8080']) {
      await o.preparar(origem);
      expect(o.permitida(origem)).toBe(true);
    }
    expect(pedidos).toHaveLength(0);
  });

  it('domínio de Revenda pronto entra pela lista do banco (com a chave do servidor)', async () => {
    const { o, pedidos } = origens([['https://app.alfa.example']]);
    expect(o.permitida('https://app.alfa.example')).toBe(false);
    await o.preparar('https://App.Alfa.example/');
    expect(o.permitida('https://app.alfa.example')).toBe(true);
    expect(pedidos[0]?.url).toBe('https://projeto-fake.supabase.co/rest/v1/rpc/origens_das_marcas');
    expect(pedidos[0]?.apikey).toBe('sb_secret_FAKE');
  });

  it('origem desconhecida é recusada, e quem tenta à toa não vira carga no banco', async () => {
    const { o, pedidos, relogio } = origens([['https://app.alfa.example']]);
    await o.preparar('https://evil.example');
    expect(o.permitida('https://evil.example')).toBe(false);
    relogio.t += 2_000;
    await o.preparar('https://evil.example');
    await o.preparar('https://outro-evil.example');
    expect(pedidos).toHaveLength(1);
    relogio.t += 11_000;
    await o.preparar('https://evil.example');
    expect(pedidos).toHaveLength(2);
  });

  it('domínio que acabou de ficar pronto entra na próxima leitura', async () => {
    const { o, relogio } = origens([[], ['https://app.alfa.example']]);
    await o.preparar('https://app.alfa.example');
    expect(o.permitida('https://app.alfa.example')).toBe(false);
    relogio.t += 11_000;
    await o.preparar('https://app.alfa.example');
    expect(o.permitida('https://app.alfa.example')).toBe(true);
  });

  it('domínio removido sai depois de um minuto', async () => {
    const { o, relogio } = origens([['https://app.alfa.example'], []]);
    await o.preparar('https://app.alfa.example');
    expect(o.permitida('https://app.alfa.example')).toBe(true);
    relogio.t += 61_000;
    await o.preparar('https://app.alfa.example');
    expect(o.permitida('https://app.alfa.example')).toBe(false);
  });

  it('banco fora do ar: mantém a última lista boa e não deixa ninguém novo entrar', async () => {
    const { o, relogio } = origens([['https://app.alfa.example'], new Error('fora do ar')]);
    await o.preparar('https://app.alfa.example');
    relogio.t += 61_000;
    await o.preparar('https://app.alfa.example');
    expect(o.permitida('https://app.alfa.example')).toBe(true);
    expect(o.permitida('https://evil.example')).toBe(false);
  });

  it('só https entra pela lista do banco', async () => {
    const { o } = origens([['http://app.alfa.example', 'javascript:alert(1)']]);
    await o.preparar('http://app.alfa.example');
    expect(o.permitida('http://app.alfa.example')).toBe(false);
  });

  it('a volta do Instagram usa a mesma lista', async () => {
    const { o } = origens([['https://app.alfa.example']]);
    await o.preparar('https://app.alfa.example');
    expect(resolveReturnTo('https://app.alfa.example', o)).toBe('https://app.alfa.example/dashboard/whatsapp-numbers');
    expect(resolveReturnTo('https://evil.example', o)).toBeNull();
    expect(resolveReturnTo('https://localhost:8081', o)).toBeNull();
  });
});

// -----------------------------------------------------------------------------
// O código das funções: nenhuma lista fixa sobrou, e toda função do navegador
// garante a lista do banco na primeira linha do handler.
// -----------------------------------------------------------------------------
const HERE = path.dirname(fileURLToPath(import.meta.url));
const FUNCOES = path.resolve(HERE, '..', '..', '..', 'supabase', 'functions');
const indices = fs
  .readdirSync(FUNCOES)
  .filter((d) => !d.startsWith('_') && fs.existsSync(path.join(FUNCOES, d, 'index.ts')))
  .map((d) => ({ nome: d, fonte: fs.readFileSync(path.join(FUNCOES, d, 'index.ts'), 'utf8') }));

describe('as três listas fixas viraram uma', () => {
  it('nenhuma função escreve a própria lista de origens do ConvoFlow', () => {
    const comLista = indices
      .filter((f) => /\[\s*['"]https:\/\/convoflow\.com\.br['"],\s*['"]https:\/\/www\.convoflow\.com\.br['"]/.test(f.fonte))
      .map((f) => f.nome);
    expect(comLista).toEqual([]);
    const logica = fs.readFileSync(path.join(FUNCOES, 'instagram-connect', 'logic.ts'), 'utf8');
    expect(logica).not.toMatch(/APP_ORIGINS/);
  });

  it('toda função que decide CORS pela origem espera a lista do banco', () => {
    const semEsperar = indices
      .filter((f) => /buildCorsHeaders|corsDaOrigem/.test(f.fonte))
      .filter((f) => !/await (corsDaOrigem|buildCorsHeaders)\(/.test(f.fonte))
      .map((f) => f.nome);
    expect(semEsperar).toEqual([]);
    const sincronas = indices.filter((f) => /=\s*buildCorsHeaders\(req\.headers\.get\('origin'\)\)/.test(f.fonte)).map((f) => f.nome);
    expect(sincronas).toEqual([]);
  });
});
