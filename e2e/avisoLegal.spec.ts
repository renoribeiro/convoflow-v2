import { test, expect as expectBase, type BrowserContext, type Page } from '@playwright/test';
import { installSupabaseMock, type MockRole } from './support/supabaseMock';

/**
 * A faixa do aviso dos Termos (2026-12-10), no navegador: Gerente e Gestor
 * veem no alto do sistema, no computador e no celular; Atendente não (o banco
 * filtra pelo público de cada aviso, avisos_legais.cargos, e o de 10/12 é só de
 * Gerente e Gestor) e superadmin nem pergunta; fechar grava e a faixa não
 * volta. Os links abrem a versão anunciada. Backend falso: nada chega ao Supabase.
 *
 *   npx playwright test e2e/avisoLegal.spec.ts
 */

test.use({ serviceWorkers: 'block' });
const expect = expectBase.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });

async function abrir(context: BrowserContext, papel: MockRole, fechados: string[]): Promise<Page> {
  await installSupabaseMock(context, papel);
  const cabecalhos = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
    'content-type': 'application/json',
  };
  await context.route('**/rest/v1/rpc/aviso_legal_atual', (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: cabecalhos })
      : route.fulfill({
          status: 200,
          headers: cabecalhos,
          // O banco de verdade só devolve o aviso a quem está no público dele.
          body: JSON.stringify(
            fechados.length || papel === 'atendente' ? [] : [{ chave: 'termos-2026-12-10', vale_desde: '2027-01-09' }],
          ),
        }));
  await context.route('**/rest/v1/rpc/fechar_aviso_legal', (route) => {
    if (route.request().method() !== 'OPTIONS') fechados.push(route.request().postDataJSON().p_aviso);
    return route.fulfill({ status: 204, headers: cabecalhos });
  });
  const page = await context.newPage();
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' }).first()).toBeVisible({ timeout: 60_000 });
  return page;
}

for (const largura of [1280, 375]) {
  for (const papel of ['gerente', 'gestor'] as const) {
    test(`${papel} vê a faixa, lê e fecha (${largura}px)`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: largura, height: 812 }, serviceWorkers: 'block' });
      const fechados: string[] = [];
      const page = await abrir(context, papel, fechados);

      const faixa = page.getByRole('region', { name: /Aviso sobre os Termos/ });
      await expect(faixa).toBeVisible();
      await expect(faixa).toContainText('passam a valer em 09/01/2027.');
      await expect(faixa.getByRole('link', { name: 'Ler os Termos de Uso' })).toHaveAttribute(
        'href',
        '/terms-of-service?versao=2026-12-10',
      );

      // Fica no alto da tela e não cria rolagem de lado.
      expect((await faixa.boundingBox())!.y).toBeLessThan(5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

      // Alvo de toque de 44 px no celular.
      if (largura === 375) {
        for (const alvo of await faixa.locator('a, button').all()) {
          expect((await alvo.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
        }
      }
      if (process.env.FOTOS) await page.screenshot({ path: `${process.env.FOTOS}/faixa-${papel}-${largura}.png` });

      const fechar = faixa.getByRole('button', { name: 'Fechar este aviso' });
      await fechar.click();
      await expect(faixa).toBeHidden();
      await expect.poll(() => fechados).toEqual(['termos-2026-12-10']);

      await page.reload();
      await expect(page.getByRole('heading', { name: 'Dashboard' }).first()).toBeVisible({ timeout: 60_000 });
      await expect(faixa).toBeHidden();
      await context.close();
    });
  }
}

for (const papel of ['atendente', 'superadmin'] as const) {
  test(`${papel} não vê a faixa`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 812 }, serviceWorkers: 'block' });
    const page = await abrir(context, papel, []);
    await expect(page.getByRole('region', { name: /Aviso sobre os Termos/ })).toHaveCount(0);
    await context.close();
  });
}
