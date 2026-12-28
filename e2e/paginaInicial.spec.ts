import { test, expect } from '@playwright/test';

/**
 * Lote 3 do checkup de celular (2026-12) na página inicial: T10, T11, T40 e
 * o que passava de 320 px. Página pública, sem servidor.
 */

test('T11: a 1440 px o destaque do título não cobre a linha de baixo', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const h1 = page.locator('h1').first();
  await expect(h1).toBeVisible({ timeout: 45_000 });
  await page.waitForTimeout(3000); // o destaque cresce em 2,5 s
  // A caixa do destaque fica dentro da primeira linha do título: não entra
  // na faixa da linha de baixo.
  const { fundoDoDestaque, topoDaLinhaDeBaixo } = await h1.evaluate((el) => {
    const destaque = el.querySelector('span')!;
    const fundo = Math.max(...Array.from(destaque.getClientRects()).map((r) => r.bottom));
    const estilo = getComputedStyle(el);
    const linha = parseFloat(estilo.lineHeight);
    const topo = el.getBoundingClientRect().top + parseFloat(estilo.paddingTop);
    const linhaDoDestaque = Math.floor((destaque.getBoundingClientRect().top - topo + 2) / linha);
    return { fundoDoDestaque: fundo, topoDaLinhaDeBaixo: topo + (linhaDoDestaque + 1) * linha };
  });
  expect(fundoDoDestaque).toBeLessThanOrEqual(topoDaLinhaDeBaixo + 1);
});

test('T10: no tema escuro os textos verdes do topo passam no contraste', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'dark', viewport: { width: 1440, height: 900 } });
  // O tema escolhido fica no localStorage (next-themes); o padrão é o claro.
  await context.addInitScript(() => localStorage.setItem('theme', 'dark'));
  const page = await context.newPage();
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('h1').first()).toBeVisible({ timeout: 45_000 });
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.waitForTimeout(1500);
  // O axe só "pede revisão" quando o fundo é translúcido (a pílula); aqui a
  // conta é feita à mão: a cor do texto contra o fundo da página, com a
  // pílula por cima quando houver.
  const contrastes = await page.evaluate(() => {
    const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]: number[]) => {
      const f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
    };
    const fundoDe = (el: Element): number[] => {
      let cor = [0, 0, 0];
      const camadas: number[][] = [];
      for (let n: Element | null = el; n; n = n.parentElement) {
        const c = rgb(getComputedStyle(n).backgroundColor);
        if (c.length >= 3 && (c[3] ?? 1) > 0) camadas.push(c);
        if (c.length >= 3 && (c[3] ?? 1) >= 1) break;
      }
      for (const c of camadas.reverse()) {
        const a = c[3] ?? 1;
        cor = [0, 1, 2].map((k) => c[k]! * a + cor[k]! * (1 - a));
      }
      return cor;
    };
    const alvos = Array.from(document.querySelectorAll('span')).filter((el) => /^(Revolucione seu WhatsApp Business|dominar o WhatsApp)$/.test(el.textContent!.trim()));
    return alvos.map((el) => {
      const a = lum(rgb(getComputedStyle(el).color));
      const b = lum(fundoDe(el));
      return { texto: el.textContent!.trim(), razao: Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 10) / 10 };
    });
  });
  expect(contrastes.length).toBe(2);
  for (const c of contrastes) expect(c.razao, c.texto).toBeGreaterThanOrEqual(4.5);
  await context.close();
});

test('T40: nenhum botão dentro de link na página inicial', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('h1').first()).toBeVisible({ timeout: 45_000 });
  const aninhados = await page.locator('a button, button a').count();
  expect(aninhados).toBe(0);
});

for (const largura of [320, 360]) {
  test(`a ${largura} px a página inicial não rola de lado`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 800 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 45_000 });
    await page.waitForTimeout(1000);
    const largos = await page.evaluate((l) =>
      Array.from(document.querySelectorAll('body *'))
        .filter((el) => el.getBoundingClientRect().right > l + 1 && getComputedStyle(el).position !== 'fixed')
        .map((el) => `${el.tagName}.${String((el as HTMLElement).className).slice(0, 50)} ${Math.round(el.getBoundingClientRect().right)}`)
        .slice(0, 5), largura);
    expect(largos).toEqual([]);
  });
}
