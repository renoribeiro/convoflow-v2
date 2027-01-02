/**
 * supabase-js com a versão inteira nas funções do servidor (item 10 da faxina
 * e entrega 1 da Revenda, 01/01/2027). "@2" solto entrega a mais nova no dia
 * da publicação: a mesma função muda de biblioteca sem ninguém ter decidido.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const PASTA = path.join(process.cwd(), 'supabase', 'functions');
// Não publicadas na entrega 1: seguem como estão no ar e saem daqui quando forem mexidas.
const AINDA_SOLTAS = [
  'alerta-cadastro', 'aviso-de-espera', 'instagram-token-renewal', 'job-worker', 'policy-watch',
  'process-campaign-dispatch', 'process-chatbot-message', 'process-followup-dispatch', 'webhook-dispatcher',
];

function arquivos(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const c = path.join(dir, e.name);
    return e.isDirectory() ? arquivos(c) : /\.ts$/.test(e.name) ? [c] : [];
  });
}

describe('versão do supabase-js nas funções', () => {
  const soltos = arquivos(PASTA)
    .filter((f) => /supabase-js@2['"]/.test(fs.readFileSync(f, 'utf8')))
    .map((f) => path.relative(PASTA, f).split(path.sep)[0]);

  it('só as funções da lista ainda dizem "@2"', () => {
    expect([...new Set(soltos)].sort()).toEqual(AINDA_SOLTAS);
  });

  it('função com deno.json leva o arquivo compartilhado para a versão dela', () => {
    for (const d of fs.readdirSync(PASTA)) {
      const mapa = path.join(PASTA, d, 'deno.json');
      if (!fs.existsSync(mapa)) continue;
      const imports = (JSON.parse(fs.readFileSync(mapa, 'utf8')) as { imports: Record<string, string> }).imports;
      const index = fs.readFileSync(path.join(PASTA, d, 'index.ts'), 'utf8');
      const daFuncao = /supabase-js@(\d+\.\d+\.\d+)/.exec(index)?.[1] ?? '2.120.0'; // nfse-worker: o cliente vem de _shared/nfse/adaptadores.ts
      expect(imports['https://esm.sh/@supabase/supabase-js@2.121.0'], d).toBe(`https://esm.sh/@supabase/supabase-js@${daFuncao}`);
    }
  });
});
