import { test, expect as expectBase, type BrowserContext, type Page } from '@playwright/test';
import { installSupabaseMock, type MockRole } from './support/supabaseMock';

/**
 * A faixa do aviso dos Termos, no navegador. Backend falso: nada chega ao
 * Supabase. O banco falso faz o que o de verdade faz: devolve a cada cargo só
 * os avisos do público dele (avisos_legais.cargos: o de 10/12 é de Gerente e
 * Gestor, o de 29/12 é dos três) e some com o que a pessoa já fechou.
 *
 *   - um aviso: aparece no alto, no computador e no celular, com alvo de toque
 *     de 44 px; fechar grava e a faixa não volta;
 *   - dois avisos (desde 2026-12-22): no computador os dois, cada um com o seu
 *     "fechar"; no celular um por vez, o mais novo primeiro, e fechado ele
 *     aparece o de 10/12. Fechar um nunca grava o outro;
 *   - links curtos "Termos" e "Política", lado a lado, só no celular.
 *
 *   npx playwright test e2e/avisoLegal.spec.ts
 *   FOTOS=<pasta> grava as fotos e a altura de cada caso em <pasta>/medidas.txt.
 */

test.use({ serviceWorkers: 'block' });
const expect = expectBase.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });

const DEZ = { chave: 'termos-2026-12-10', vale_desde: '2027-01-09', cargos: ['gerente', 'gestor'] };
const VINTE_NOVE = { chave: 'termos-2026-12-29', vale_desde: '2027-01-28', cargos: ['gerente', 'gestor', 'atendente'] };
type Aviso = typeof DEZ;

async function abrir(
  context: BrowserContext,
  papel: MockRole,
  emCurso: Aviso[],
  fechados: string[],
  tema?: 'light' | 'dark',
): Promise<Page> {
  await installSupabaseMock(context, papel);
  if (tema) await context.addInitScript((t) => window.localStorage.setItem('theme', t), tema);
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
          body: JSON.stringify(
            emCurso
              .filter((a) => a.cargos.includes(papel) && !fechados.includes(a.chave))
              .map(({ chave, vale_desde }) => ({ chave, vale_desde })),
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

const regiao = (page: Page) => page.getByRole('region', { name: /Aviso sobre os Termos/ });
const linha = (page: Page, chave: string) => regiao(page).locator(`[data-aviso="${chave}"]`);
const FECHAR_DEZ = 'Fechar o aviso das versões que valem a partir de 09/01/2027';
const FECHAR_VINTE_NOVE = 'Fechar o aviso das versões que valem a partir de 28/01/2027';

async function semRolagemDeLado(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}
async function alvosDe44(page: Page) {
  for (const alvo of await regiao(page).locator('a:visible, button:visible').all()) {
    const caixa = (await alvo.boundingBox())!;
    expect(caixa.height).toBeGreaterThanOrEqual(43.5);
    expect(caixa.width).toBeGreaterThanOrEqual(43.5);
  }
}

for (const largura of [1280, 375]) {
  for (const papel of ['gerente', 'gestor'] as const) {
    test(`${papel} vê a faixa de 10/12, lê e fecha (${largura}px)`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: largura, height: 812 }, serviceWorkers: 'block' });
      const fechados: string[] = [];
      const page = await abrir(context, papel, [DEZ], fechados);

      const faixa = regiao(page);
      await expect(faixa).toBeVisible();
      await expect(faixa).toContainText('passam a valer em 09/01/2027.');
      await expect(faixa.getByRole('link', { name: 'Ler os Termos de Uso que valem a partir de 09/01/2027' })).toHaveAttribute(
        'href',
        '/terms-of-service?versao=2026-12-10',
      );

      // Fica no alto da tela e não cria rolagem de lado.
      expect((await faixa.boundingBox())!.y).toBeLessThan(5);
      await semRolagemDeLado(page);
      if (largura === 375) await alvosDe44(page);

      await faixa.getByRole('button', { name: FECHAR_DEZ }).click();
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
  test(`${papel} não vê a faixa de 10/12`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 812 }, serviceWorkers: 'block' });
    const page = await abrir(context, papel, [DEZ], []);
    await expect(regiao(page)).toHaveCount(0);
    await context.close();
  });
}

test.describe('dois avisos ao mesmo tempo (10/12 e 29/12)', () => {
  for (const papel of ['gerente', 'gestor'] as const) {
    test(`${papel}, celular: um por vez, o mais novo primeiro; fechar um não grava o outro`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
      const fechados: string[] = [];
      const page = await abrir(context, papel, [DEZ, VINTE_NOVE], fechados);

      await expect(linha(page, 'termos-2026-12-29')).toBeVisible();
      await expect(linha(page, 'termos-2026-12-10')).toBeHidden();
      await expect(regiao(page)).toContainText('Valem a partir de 28/01/2027.');
      // Links curtos, lado a lado, com 44 px de toque.
      const termos = regiao(page).getByRole('link', { name: 'Ler os Termos de Uso que valem a partir de 28/01/2027' });
      const politica = regiao(page).getByRole('link', { name: 'Ler a Política de Privacidade que vale a partir de 28/01/2027' });
      await expect(termos).toHaveText('Termos', { useInnerText: true });
      await expect(politica).toHaveText('Política', { useInnerText: true });
      const [t, p] = [(await termos.boundingBox())!, (await politica.boundingBox())!];
      expect(Math.abs(t.y - p.y)).toBeLessThan(2);
      expect(p.x).toBeGreaterThan(t.x + t.width);
      await alvosDe44(page);
      await semRolagemDeLado(page);

      await regiao(page).getByRole('button', { name: FECHAR_VINTE_NOVE }).click();
      await expect(linha(page, 'termos-2026-12-29')).toHaveCount(0);
      await expect(linha(page, 'termos-2026-12-10')).toBeVisible();
      await expect(regiao(page)).toContainText('passam a valer em 09/01/2027.');
      await expect.poll(() => fechados).toEqual(['termos-2026-12-29']);

      // Na próxima visita volta só o de 10/12.
      await page.reload();
      await expect(linha(page, 'termos-2026-12-10')).toBeVisible();
      await expect(linha(page, 'termos-2026-12-29')).toHaveCount(0);

      await regiao(page).getByRole('button', { name: FECHAR_DEZ }).click();
      await expect(regiao(page)).toBeHidden();
      await expect.poll(() => fechados).toEqual(['termos-2026-12-29', 'termos-2026-12-10']);
      await context.close();
    });

    test(`${papel}, computador: os dois, cada um com o seu fechar`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
      const fechados: string[] = [];
      const page = await abrir(context, papel, [DEZ, VINTE_NOVE], fechados);

      await expect(linha(page, 'termos-2026-12-10')).toBeVisible();
      await expect(linha(page, 'termos-2026-12-29')).toBeVisible();
      await expect(regiao(page).getByRole('link', { name: /^Ler os Termos de Uso/ }).first()).toHaveText('Ler os Termos de Uso', { useInnerText: true });
      const [dez, vinte] = [(await linha(page, 'termos-2026-12-10').boundingBox())!, (await linha(page, 'termos-2026-12-29').boundingBox())!];
      expect(dez.y).toBeLessThan(vinte.y);

      await regiao(page).getByRole('button', { name: FECHAR_DEZ }).click();
      await expect(linha(page, 'termos-2026-12-10')).toHaveCount(0);
      await expect(linha(page, 'termos-2026-12-29')).toBeVisible();
      await expect.poll(() => fechados).toEqual(['termos-2026-12-10']);
      await context.close();
    });
  }

  for (const largura of [390, 1440]) {
    test(`atendente vê só o de 29/12 (${largura}px)`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: largura, height: 844 }, serviceWorkers: 'block' });
      const fechados: string[] = [];
      const page = await abrir(context, 'atendente', [DEZ, VINTE_NOVE], fechados);
      await expect(linha(page, 'termos-2026-12-29')).toBeVisible();
      await expect(linha(page, 'termos-2026-12-10')).toHaveCount(0);
      await regiao(page).getByRole('button', { name: FECHAR_VINTE_NOVE }).click();
      await expect(regiao(page)).toBeHidden();
      await expect.poll(() => fechados).toEqual(['termos-2026-12-29']);
      await context.close();
    });
  }
});

// Fotos e medidas (só com FOTOS=<pasta>): um e dois avisos, 390 e 1440, claro e escuro.
// A medida é a altura da faixa sobre a altura da janela.
const FOTOS = process.env.FOTOS;
test.describe('fotos da faixa', () => {
  test.skip(!FOTOS, 'só com FOTOS=<pasta>');
  const casos: { papel: MockRole; emCurso: Aviso[]; nome: string }[] = [
    { papel: 'gerente', emCurso: [DEZ, VINTE_NOVE], nome: 'dois-avisos-gerente' },
    { papel: 'gestor', emCurso: [DEZ, VINTE_NOVE], nome: 'dois-avisos-gestor' },
    { papel: 'atendente', emCurso: [DEZ, VINTE_NOVE], nome: 'um-aviso-atendente' },
    { papel: 'gerente', emCurso: [VINTE_NOVE], nome: 'um-aviso-gerente' },
    // O que fica no celular depois de fechar o de 29/12.
    { papel: 'gerente', emCurso: [DEZ], nome: 'so-o-de-10-12-gerente' },
  ];
  for (const c of casos) {
    for (const [largura, altura] of [[390, 844], [1440, 900]] as const) {
      for (const tema of ['light', 'dark'] as const) {
        test(`${c.nome} ${largura} ${tema}`, async ({ browser }) => {
          const fs = await import('node:fs');
          const context = await browser.newContext({ viewport: { width: largura, height: altura }, serviceWorkers: 'block' });
          const page = await abrir(context, c.papel, c.emCurso, [], tema);
          await expect(regiao(page)).toBeVisible();
          await page.waitForTimeout(800);
          const caixa = (await regiao(page).boundingBox())!;
          const lateral = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          const escuro = await page.evaluate(() => document.documentElement.classList.contains('dark'));
          fs.appendFileSync(
            `${FOTOS}/medidas.txt`,
            `${c.nome}\t${largura}x${altura}\t${tema}\tescuro=${escuro}\taltura=${Math.round(caixa.height)}px\t` +
              `${Math.round((caixa.height / altura) * 100)}%\tlateral=${lateral}\n`,
          );
          await page.screenshot({ path: `${FOTOS}/${largura}-${c.nome}-${tema === 'light' ? 'claro' : 'escuro'}.png` });
          await context.close();
        });
      }
    }
  }
});
