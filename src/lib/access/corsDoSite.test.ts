/**
 * Função chamada pelo site responde com o endereço de quem chamou (2026-12-17).
 *
 * O site fica em https://www.convoflow.com.br (o endereço sem www redireciona
 * para ele). O `corsHeaders` fixo de supabase/functions/_shared/validation.ts
 * sempre responde o endereço SEM www, e o navegador no www recusa a resposta:
 * foi assim que a conferência da cidade do CNPJ (dados-fiscais-receita) e o
 * PDF da nota (nfse-admin) pararam de funcionar na tela. Função que o site
 * chama monta o cabeçalho com buildCorsHeaders(req.headers.get('origin')).
 *
 * Este teste acha toda função cujo nome aparece no código do site e reprova a
 * que importa o `corsHeaders` fixo. Nome que aparece no site sem ser chamado
 * pelo navegador vai em NAO_CHAMADAS_PELO_NAVEGADOR, com o motivo.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

// _shared/validation.ts lê Deno.env ao carregar; aqui não há Deno.
const ambiente = vi.hoisted(() => {
  const valores: Record<string, string | undefined> = {};
  (globalThis as { Deno?: unknown }).Deno = { env: { get: (k: string) => valores[k] } };
  return valores;
});

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const FUNCOES = path.join(ROOT, 'supabase', 'functions');
const SRC = path.join(ROOT, 'src');

/** O nome aparece no site, mas o navegador não chama a função. */
const NAO_CHAMADAS_PELO_NAVEGADOR: Record<string, string> = {
  'evolution-webhook': 'o endereço é mostrado para configurar o webhook no servidor Evolution',
  'stripe-webhook': 'o endereço é mostrado ao superadmin para configurar o webhook no Stripe',
  'aviso-legal': 'o nome é só a chave do cache de useAvisoLegal; a função é de servidor',
};

function arquivosDoSite(dir: string, saida: string[] = []): string[] {
  for (const nome of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, nome.name);
    if (nome.isDirectory()) arquivosDoSite(p, saida);
    else if (/\.(ts|tsx)$/.test(nome.name) && !/\.(test|spec)\.(ts|tsx)$/.test(nome.name)) saida.push(p);
  }
  return saida;
}

function arquivosDaFuncao(nome: string): string[] {
  const dir = path.join(FUNCOES, nome);
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((f) => f.isFile() && f.name.endsWith('.ts') && !f.name.endsWith('.test.ts'))
    .map((f) => path.join(dir, f.name));
}

const PASTAS = fs
  .readdirSync(FUNCOES, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('_') && fs.existsSync(path.join(FUNCOES, d.name, 'index.ts')))
  .map((d) => d.name);

const CODIGO_DO_SITE = arquivosDoSite(SRC)
  .map((f) => fs.readFileSync(f, 'utf8'))
  .join('\n');

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** O nome aparece no site entre aspas ou num endereço /functions/v1/? */
const citadaNoSite = (nome: string) => {
  const n = escapar(nome);
  return new RegExp(`['"\`]${n}['"\`]|functions/v1/${n}\\b`).test(CODIGO_DO_SITE);
};

const CHAMADAS_PELO_SITE = PASTAS.filter(citadaNoSite).filter((nome) => !(nome in NAO_CHAMADAS_PELO_NAVEGADOR));

const IMPORTA_O_FIXO = /import\s*\{[^}]*\bcorsHeaders\b[^}]*\}\s*from\s*['"]\.\.\/_shared\/validation\.ts['"]/;

describe('função chamada pelo site e o endereço com www', () => {
  it('acha as funções que o site chama (a busca não está vazia)', () => {
    expect(CHAMADAS_PELO_SITE).toEqual(expect.arrayContaining(['nfse-admin', 'dados-fiscais-receita', 'whatsapp-send-message']));
  });

  it('nenhuma importa o corsHeaders fixo (que responde sem www)', () => {
    const erradas = CHAMADAS_PELO_SITE.filter((nome) =>
      arquivosDaFuncao(nome).some((f) => IMPORTA_O_FIXO.test(fs.readFileSync(f, 'utf8'))),
    );
    expect(erradas).toEqual([]);
  });

  // S20 (checkup 2026-12): create-checkout-session, cobranca-boleto e
  // stripe-admin respondiam "*" (qualquer site lia a resposta).
  it('nenhuma responde a qualquer site ("*")', () => {
    const abertas = CHAMADAS_PELO_SITE.filter((nome) =>
      arquivosDaFuncao(nome).some((f) => /Access-Control-Allow-Origin['"]?\s*:\s*['"]\*['"]/.test(fs.readFileSync(f, 'utf8'))),
    );
    expect(abertas).toEqual([]);
  });

  it('stripe-webhook não manda CORS nenhum (quem chama é o Stripe)', () => {
    const codigo = arquivosDaFuncao('stripe-webhook').map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    expect(codigo).not.toMatch(/Access-Control-Allow/);
    expect(codigo).not.toMatch(/corsHeaders/);
  });

  it('a lista de exceções só tem função que existe e que o site cita', () => {
    for (const nome of Object.keys(NAO_CHAMADAS_PELO_NAVEGADOR)) {
      expect(PASTAS).toContain(nome);
      expect(citadaNoSite(nome), `${nome} não é mais citada no site: tire a exceção`).toBe(true);
    }
  });
});

describe('buildCorsHeaders', () => {
  const caminho = '../../../supabase/functions/_shared/validation';

  it('devolve o www e o endereço sem www, e nunca um endereço estranho', async () => {
    const { buildCorsHeaders } = await import(/* @vite-ignore */ caminho);
    const origem = (o: string | null) => buildCorsHeaders(o)['Access-Control-Allow-Origin'];
    expect(origem('https://www.convoflow.com.br')).toBe('https://www.convoflow.com.br');
    expect(origem('https://convoflow.com.br')).toBe('https://convoflow.com.br');
    expect(origem('https://intruso.example')).toBe('https://convoflow.com.br');
    expect(origem(null)).toBe('https://convoflow.com.br');
  });

  it('CORS_ALLOWED_ORIGIN vale, e a lista não cresce a cada chamada', async () => {
    // Na Revenda a lista mora em _shared/origens-permitidas.ts: o segredo é lido
    // uma vez por instância da função (trocar o segredo reinicia as funções).
    // Antes, cada chamada empurrava o segredo para a lista fixa e ela crescia.
    vi.resetModules();
    ambiente.CORS_ALLOWED_ORIGIN = 'https://extra.example, https://outro.example';
    try {
      const { buildCorsHeaders } = await import(/* @vite-ignore */ caminho);
      const { origensPermitidas, ORIGENS_DO_CONVOFLOW } = await import(
        /* @vite-ignore */ caminho.replace(/validation$/, 'origens-permitidas')
      );
      const origem = (o: string) => buildCorsHeaders(o)['Access-Control-Allow-Origin'];
      for (let i = 0; i < 50; i++) expect(origem('https://extra.example')).toBe('https://extra.example');
      expect(origem('https://outro.example')).toBe('https://outro.example');
      expect(origem('https://intruso.example')).toBe('https://convoflow.com.br');
      expect(origensPermitidas.origensFixas()).toHaveLength(ORIGENS_DO_CONVOFLOW.length + 2);
    } finally {
      ambiente.CORS_ALLOWED_ORIGIN = undefined;
      vi.resetModules();
    }
  });
});
