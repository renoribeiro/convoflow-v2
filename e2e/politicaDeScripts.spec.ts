/**
 * Política de scripts (CSP, modo relatório; S05, checkup 2026-12) contra as
 * telas de verdade. O cabeçalho do vercel.json é posto na página por este
 * teste (o servidor local não lê o vercel.json) e cada aviso do navegador
 * ("bloquearia isto") é contado. Nenhuma tela pode gerar aviso: aviso aqui é
 * endereço que falta na lista ou script que não devia estar no site.
 *
 * Melhor contra o build (o servidor de desenvolvimento põe um script em linha
 * que o site publicado não tem; ele é ignorado aqui):
 *   npm run build && npx vite preview --port 4173
 *   E2E_BASE_URL=http://localhost:4173 npx playwright test e2e/politicaDeScripts.spec.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, type Page } from '@playwright/test';
import { installSupabaseMock, type MockRole } from './support/supabaseMock';

test.use({ serviceWorkers: 'block' });
test.describe.configure({ timeout: 120_000 });

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VERCEL = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'vercel.json'), 'utf8'));
const CSP: string = VERCEL.headers[0].headers.find((h: { key: string }) => h.key === 'Content-Security-Policy-Report-Only').value;

interface Aviso { diretiva: string; bloqueado: string; amostra: string; pagina: string }

async function prepararPagina(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { __avisosCsp: unknown[] }).__avisosCsp = [];
    document.addEventListener('securitypolicyviolation', (e) => {
      (window as unknown as { __avisosCsp: unknown[] }).__avisosCsp.push({
        diretiva: e.effectiveDirective,
        bloqueado: e.blockedURI,
        amostra: (e.sample || '').slice(0, 60),
        pagina: location.pathname,
      });
    });
  });
  // O documento ganha o cabeçalho; o relatório (/api/csp) não sai do navegador.
  await page.route('**/*', async (route) => {
    const req = route.request();
    if (req.url().includes('/api/csp')) return route.fulfill({ status: 204 });
    if (req.resourceType() !== 'document') return route.fallback();
    const resp = await route.fetch();
    return route.fulfill({ response: resp, headers: { ...resp.headers(), 'content-security-policy-report-only': CSP } });
  });
}

async function avisos(page: Page): Promise<Aviso[]> {
  const lista = (await page.evaluate(() => (window as unknown as { __avisosCsp: Aviso[] }).__avisosCsp ?? [])) as Aviso[];
  // Só do servidor de desenvolvimento: o preâmbulo do React em linha.
  return lista.filter((a) => !(a.bloqueado === 'inline' && /RefreshRuntime|injectIntoGlobalHook|react-refresh/.test(a.amostra)));
}

const PUBLICAS = ['/', '/auth', '/cadastro', '/definir-senha', '/terms-of-service', '/privacy-policy', '/exclusao-de-dados'];
const POR_CARGO: Record<MockRole, string[]> = {
  gerente: ['/dashboard', '/dashboard/conversations', '/dashboard/contacts', '/dashboard/funnel', '/dashboard/whatsapp-numbers', '/dashboard/settings', '/dashboard/help', '/dashboard/campaigns', '/dashboard/automation', '/dashboard/chatbots'],
  superadmin: ['/dashboard/admin', '/dashboard/admin/users'],
  gestor: [],
  atendente: [],
};

test('telas públicas: nenhum aviso da política', async ({ context }) => {
  await installSupabaseMock(context, 'gerente', { sessao: false });
  const page = await context.newPage();
  await prepararPagina(page);
  const todos: Aviso[] = [];
  for (const p of PUBLICAS) {
    await page.goto(p);
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.waitForTimeout(500);
    todos.push(...(await avisos(page)));
  }
  expect(todos).toEqual([]);
});

for (const cargo of ['gerente', 'superadmin'] as const) {
  test(`painel do ${cargo}: nenhum aviso da política`, async ({ context }) => {
    await installSupabaseMock(context, cargo);
    const page = await context.newPage();
    await prepararPagina(page);
    const todos: Aviso[] = [];
    for (const p of POR_CARGO[cargo]) {
      await page.goto(p);
      await page.waitForLoadState('networkidle').catch(() => undefined);
      await page.waitForTimeout(800);
      todos.push(...(await avisos(page)));
    }
    expect(todos).toEqual([]);
  });
}
