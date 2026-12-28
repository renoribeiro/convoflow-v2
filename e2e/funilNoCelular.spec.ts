import { test, expect, devices, type BrowserContext, type Page } from '@playwright/test';
import { installSupabaseMock } from './support/supabaseMock';

/**
 * Funil no celular e no teclado (checkup 2026-12, item 8, lote 1).
 *
 * Antes: no celular o dedo não arrastava (a tela rolava e nada era gravado),
 * o menu do cartão não tinha "Mover para etapa", e no teclado o cartão andava
 * 25 px por seta e caía na mesma coluna. Agora: toque LONGO arrasta, deslizar
 * sem segurar rola; o menu tem "Mover para etapa"; as setas trocam de coluna.
 * Tudo grava pelo mesmo caminho (um PATCH em contacts com o id do cartão).
 *
 * Dados inventados; nada sai do navegador.
 */

const E1 = 'aaaaaaaa-0000-4000-8000-0000000000e1';
const E2 = 'aaaaaaaa-0000-4000-8000-0000000000e2';
const E3 = 'aaaaaaaa-0000-4000-8000-0000000000e3';
const ANA = 'aaaaaaaa-0000-4000-8000-000000000101';
const BETO = 'aaaaaaaa-0000-4000-8000-000000000102';
const CARLA = 'aaaaaaaa-0000-4000-8000-000000000103';

const CABECALHOS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-expose-headers': '*',
  'content-type': 'application/json',
};

const ETAPAS = [
  { id: E1, name: 'Novo contato', color: 'blue', order: 1 },
  { id: E2, name: 'Proposta', color: 'amber', order: 2 },
  { id: E3, name: 'Fechado', color: 'green', order: 3 },
];
const contato = (id: string, name: string, etapa: string, i: number) => ({
  id, name, email: null, phone: `55119999900${i}0`, channel: 'whatsapp', username: null,
  lead_source_id: null, current_stage_id: etapa, created_at: '2026-12-01T12:00:00Z',
});
// Sete cartões a mais na primeira coluna: a lista dela rola para baixo.
const MAIS = Array.from({ length: 7 }, (_, i) => contato(`aaaaaaaa-0000-4000-8000-00000000020${i}`, `Pessoa Teste ${i + 1}`, E1, 4 + i));
const CONTATOS = [contato(ANA, 'Ana Teste', E1, 1), contato(BETO, 'Beto Teste', E1, 2), contato(CARLA, 'Carla Teste', E2, 3), ...MAIS];

/** Serve o quadro e devolve a lista de PATCH em contacts (o que seria gravado). */
async function prepararFunil(context: BrowserContext): Promise<Array<{ url: string; body: Record<string, unknown> }>> {
  const gravados: Array<{ url: string; body: Record<string, unknown> }> = [];
  await installSupabaseMock(context, 'atendente');
  await context.route(/\/rest\/v1\/funnel_stages/, (route) =>
    route.fulfill({ status: 200, headers: { ...CABECALHOS, 'content-range': '*/' + 10 }, body: JSON.stringify(ETAPAS) }),
  );
  await context.route(/\/rest\/v1\/contacts/, (route) => {
    const req = route.request();
    if (req.method() === 'PATCH') {
      gravados.push({ url: req.url(), body: req.postDataJSON() });
      return route.fulfill({ status: 200, headers: CABECALHOS, body: '[]' });
    }
    if (req.method() !== 'GET') return route.fallback();
    return route.fulfill({ status: 200, headers: { ...CABECALHOS, 'content-range': '*/' + 10 }, body: JSON.stringify(CONTATOS) });
  });
  return gravados;
}

async function abrirFunil(page: Page) {
  await page.goto('/dashboard/funnel', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Ana Teste, na etapa Novo contato' })).toBeVisible({ timeout: 45_000 });
}

function gravouEtapa(gravados: Array<{ url: string; body: Record<string, unknown> }>, contatoId: string, etapaId: string) {
  return gravados.some((g) => g.url.includes(`id=eq.${contatoId}`) && g.body.current_stage_id === etapaId);
}

test.describe('Funil no computador, pelo teclado', () => {
  test('espaço, seta para a direita, espaço: o cartão vai para a etapa seguinte (soltando sobre outro cartão)', async ({ context }) => {
    const gravados = await prepararFunil(context);
    const page = await context.newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrirFunil(page);
    await page.getByRole('button', { name: 'Ana Teste, na etapa Novo contato' }).focus();
    await page.keyboard.press('Space');
    // Como uma pessoa: espera o cartão ser pego (o anúncio) antes da seta.
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText(/pego|sobre a etapa Novo contato/);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText('sobre a etapa Proposta');
    await page.keyboard.press('Space');
    await expect.poll(() => gravouEtapa(gravados, ANA, E2)).toBe(true);
    // O leitor de tela ouviu o nome, não o código.
    const falado = await page.locator('[id^="DndLiveRegion"]').allTextContents();
    expect(falado.join(' ')).toContain('Ana Teste movido para a etapa Proposta');
    expect(falado.join(' ')).not.toMatch(/aaaaaaaa-/);
  });

  test('Esc cancela e não grava nada', async ({ context }) => {
    const gravados = await prepararFunil(context);
    const page = await context.newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    await abrirFunil(page);
    await page.getByRole('button', { name: 'Beto Teste, na etapa Novo contato' }).focus();
    await page.keyboard.press('Space');
    // Como uma pessoa: espera o cartão ser pego (o anúncio) antes da seta.
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText(/pego|sobre a etapa Novo contato/);
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[id^="DndLiveRegion"]')).toContainText('sobre a etapa Proposta');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    expect(gravados).toEqual([]);
  });
});

test.describe('Funil no celular', () => {
  // O Pixel 7 sem o defaultBrowserType (que exigiria outro processo).
  const { defaultBrowserType: _motor, ...pixel7 } = devices['Pixel 7'];
  test.use(pixel7);

  test('"Mover para etapa" no menu do cartão grava a etapa escolhida', async ({ context }) => {
    const gravados = await prepararFunil(context);
    const page = await context.newPage();
    await abrirFunil(page);
    await page.getByRole('button', { name: 'Ações de Ana Teste' }).tap();
    const fechado = page.getByRole('menuitemradio', { name: 'Fechado' });
    await expect(page.getByRole('menuitemradio', { name: /Novo contato/ })).toHaveAttribute('aria-checked', 'true');
    await fechado.tap();
    await expect.poll(() => gravouEtapa(gravados, ANA, E3)).toBe(true);
  });

  test('toque longo arrasta; deslizar sem segurar rola a tela e não grava nada', async ({ context, browserName }) => {
    test.skip(browserName !== 'chromium', 'toque pelo protocolo do Chromium');
    const gravados = await prepararFunil(context);
    const page = await context.newPage();
    await abrirFunil(page);
    const cdp = await context.newCDPSession(page);
    const toque = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });

    const quadro = page.locator('[data-stage-id]').first().locator('xpath=..');
    const cartao = await page.getByRole('button', { name: 'Beto Teste, na etapa Novo contato' }).boundingBox();
    if (!cartao) throw new Error('sem cartão');
    const x0 = cartao.x + cartao.width / 2;
    const y0 = cartao.y + 20;

    // 1) Deslizar para o lado, sem segurar: o quadro rola, nada é gravado.
    const antes = await quadro.evaluate((el) => el.scrollLeft);
    await toque('touchStart', x0, y0);
    for (let i = 1; i <= 10; i++) await toque('touchMove', x0 - i * 20, y0);
    await toque('touchEnd', 0, 0);
    await page.waitForTimeout(500);
    expect(await quadro.evaluate((el) => el.scrollLeft)).toBeGreaterThan(antes);
    expect(gravados).toEqual([]);

    // 2) Deslizar para baixo, sem segurar: a página rola.
    await quadro.evaluate((el) => { el.scrollLeft = 0; });
    const yAntes = await page.evaluate(() => window.scrollY + [...document.querySelectorAll('*')].reduce((t, el) => t + el.scrollTop, 0));
    await toque('touchStart', x0, y0 + 40);
    for (let i = 1; i <= 10; i++) await toque('touchMove', x0, y0 + 40 - i * 25);
    await toque('touchEnd', 0, 0);
    await page.waitForTimeout(500);
    const yDepois = await page.evaluate(() => window.scrollY + [...document.querySelectorAll('*')].reduce((t, el) => t + el.scrollTop, 0));
    expect(yDepois).toBeGreaterThan(yAntes);
    expect(gravados).toEqual([]);

    // 3) Toque longo e arrastar para a coluna seguinte: grava.
    await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach((el) => { if (el.scrollTop) el.scrollTop = 0; }); });
    const c = await page.getByRole('button', { name: 'Beto Teste, na etapa Novo contato' }).boundingBox();
    const destino = await page.locator(`[data-stage-id="${E2}"]`).boundingBox();
    if (!c || !destino) throw new Error('sem posições');
    const xs = c.x + c.width / 2;
    const ys = c.y + 20;
    const xd = Math.min(destino.x + 30, 385);
    await toque('touchStart', xs, ys);
    await page.waitForTimeout(450);
    for (let i = 1; i <= 12; i++) await toque('touchMove', xs + ((xd - xs) * i) / 12, ys + 10);
    await page.waitForTimeout(150);
    await toque('touchEnd', 0, 0);
    // Com o dedo na borda o quadro rola sozinho (como no computador): o cartão
    // pode cair em Proposta ou já em Fechado. O que importa: saiu de Novo contato.
    await expect.poll(() => gravouEtapa(gravados, BETO, E2) || gravouEtapa(gravados, BETO, E3)).toBe(true);
  });
});
