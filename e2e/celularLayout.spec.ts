import { test, expect } from '@playwright/test';
import { installSupabaseMock } from './support/supabaseMock';

/**
 * Lotes 2 e 3 do checkup de celular (2026-12): medidas que o olho via e o
 * teste de unidade não pega (jsdom não tem layout). Servidor simulado.
 */

test.describe('Dashboard no celular', () => {
  test('T15: a 320 px, a descrição de "Por atendente" usa a largura do cartão', async ({ context }) => {
    await installSupabaseMock(context, 'gestor');
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    const cabecalho = page.locator('[data-testid="attendant-metrics-section"] > div').first();
    await expect(cabecalho).toBeVisible({ timeout: 45_000 });
    const descricao = cabecalho.locator('p').first();
    const larguraTexto = (await descricao.boundingBox())!.width;
    const larguraCartao = (await cabecalho.boundingBox())!.width;
    // Lado a lado com o botão, o texto ficava com ~158 px (3 palavras por linha).
    expect(larguraTexto).toBeGreaterThan(larguraCartao * 0.8);
    const botao = cabecalho.getByRole('button', { name: /Ver sem responsável/ });
    const b = (await botao.boundingBox())!;
    expect(b.x + b.width).toBeLessThanOrEqual(320);
  });
});

/** Quanto a página ou o elemento rola de lado (0 = nada). */
const rolagemLateral = (el: Element) => el.scrollWidth - el.clientWidth;

test.describe('Cortes pequenos a 320 px (T33)', () => {
  test('calendário de Follow ups mostra os sete dias sem rolar de lado', async ({ context }) => {
    await installSupabaseMock(context, 'gestor');
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto('/dashboard/followups', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /Calendário/ }).first().click({ timeout: 45_000 });
    const janela = page.locator('[role="dialog"]');
    await expect(janela).toBeVisible();
    await expect(janela.getByText('Sáb', { exact: true })).toBeVisible();
    await page.waitForTimeout(300);
    const sab = (await janela.getByText('Sáb', { exact: true }).boundingBox())!;
    expect(sab.x + sab.width, 'sábado fora da tela').toBeLessThanOrEqual(320);
    // Nada dentro da janela rola de lado (caixas com rolagem lateral própria).
    const rola = await janela.evaluate((el) =>
      Math.max(
        ...[el, ...Array.from(el.querySelectorAll('*'))]
          .filter((n) => n === el || ['auto', 'scroll'].includes(getComputedStyle(n).overflowX))
          .map((n) => n.scrollWidth - n.clientWidth),
      ),
    );
    expect(rola).toBeLessThanOrEqual(1);
    // O mês sai "Dezembro de 2026", não "Dezembro De 2026" (T35).
    const mes = await janela.locator('h3').first().evaluate((el) => getComputedStyle(el).textTransform);
    expect(mes).not.toBe('capitalize');
  });

  test('Filtrar Conversas: as datas cabem no campo', async ({ context }) => {
    await installSupabaseMock(context, 'gestor');
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto('/dashboard/conversations', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Filtros' }).first().click({ timeout: 45_000 });
    const janela = page.locator('[role="dialog"]');
    await expect(janela).toBeVisible();
    const de = janela.locator('button:has-text("Selecione uma data")').first();
    await expect(de).toBeVisible();
    const sobra = await de.evaluate(rolagemLateral);
    expect(sobra, 'o texto da data sai do botão').toBeLessThanOrEqual(1);
    const b = (await de.boundingBox())!;
    expect(b.x + b.width).toBeLessThanOrEqual(320);
  });

  test('Horário de atendimento: os dois horários cabem na linha', async ({ context }) => {
    await installSupabaseMock(context, 'gestor');
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 760 });
    await page.goto('/dashboard/settings?tab=horario', { waitUntil: 'domcontentloaded' });
    const fecha = page.getByLabel(/fecha às/).first();
    await expect(fecha).toBeVisible({ timeout: 45_000 });
    const b = (await fecha.boundingBox())!;
    expect(b.x + b.width, 'o campo "fecha às" sai da tela').toBeLessThanOrEqual(320);
    const rola = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(rola).toBeLessThanOrEqual(0);
  });
});

test.describe('Alvos de 44 px em tela de toque (item 10)', () => {
  /** Botões visíveis do <main> menores que 44 px de altura (fora os de alvo expandido). */
  const pequenos = (page: import('@playwright/test').Page) =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll('main button, main [role="tab"], main [role="combobox"]'))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !el.hasAttribute('data-alvo-expandido') && el.getAttribute('role') !== 'switch' && el.getAttribute('role') !== 'checkbox' && el.getAttribute('role') !== 'radio';
        })
        .filter((el) => el.getBoundingClientRect().height < 43.5)
        .map((el) => `${el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 30)} ${Math.round(el.getBoundingClientRect().height)}`),
    );

  test('tablet de toque a 1024 px: botões, abas e caixas com 44 px', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true });
    await installSupabaseMock(context, 'gestor');
    const page = await context.newPage();
    await page.goto('/dashboard/contacts', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main h1').first()).toBeVisible({ timeout: 45_000 });
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
    expect(await pequenos(page)).toEqual([]);
    await context.close();
  });

  test('computador com mouse a 1440 px: nada muda (botões pequenos continuam pequenos)', async ({ context }) => {
    await installSupabaseMock(context, 'gestor');
    const page = await context.newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard/contacts', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('main h1').first()).toBeVisible({ timeout: 45_000 });
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(false);
    expect((await pequenos(page)).length).toBeGreaterThan(0);
  });
});

test.describe('Lote 3: alinhamento e quebra de texto', () => {
  test('T28: em Avisos para sistemas, "Nome" e "Endereço" ficam na mesma altura', async ({ context }) => {
    await installSupabaseMock(context, 'gerente');
    const page = await context.newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard/settings?tab=integrations', { waitUntil: 'domcontentloaded' });
    const nome = page.locator('#webhook-name');
    await expect(nome).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText('Avisos para outros sistemas')).toHaveCount(0);
    const a = (await nome.boundingBox())!;
    const b = (await page.locator('#webhook-url').boundingBox())!;
    // Antes o campo ao lado do "?" subia 8 px.
    expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(1);
  });

  test('T34: a 1024 px, o e-mail em Contatos só quebra depois do @ ou antes de um ponto', async ({ context }) => {
    await installSupabaseMock(context, 'gerente');
    const page = await context.newPage();
    await page.setViewportSize({ width: 1024, height: 900 });
    await page.goto('/dashboard/contacts', { waitUntil: 'domcontentloaded' });
    const emails = page.locator('main p').filter({ hasText: /@/ });
    await expect(emails.first()).toBeVisible({ timeout: 45_000 });
    const quebrasErradas = await emails.evaluateAll((ps) => {
      const ruins: string[] = [];
      for (const p of ps) {
        // Junta os caracteres na ordem, com a linha (top) de cada um.
        const chars: { c: string; top: number }[] = [];
        const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const t = n.textContent ?? '';
          for (let i = 0; i < t.length; i++) {
            const r = document.createRange();
            r.setStart(n, i);
            r.setEnd(n, i + 1);
            const rect = r.getClientRects()[0];
            if (rect) chars.push({ c: t[i], top: Math.round(rect.top) });
          }
        }
        for (let i = 1; i < chars.length; i++) {
          if (chars[i].top > chars[i - 1].top + 2) {
            const ok = chars[i - 1].c === '@' || chars[i].c === '.';
            if (!ok) ruins.push(chars.map((x) => x.c).join(''));
          }
        }
      }
      return ruins;
    });
    expect(quebrasErradas).toEqual([]);
  });
});

test.describe('Sobras a 320 px (item 7)', () => {
  test('Distribuição: o botão "Dividir igualmente" não empurra a tela para o lado', async ({ context }) => {
    await installSupabaseMock(context, 'gestor');
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/dashboard/settings?tab=visibility', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('button', { name: /Dividir igualmente/ })).toBeVisible({ timeout: 45_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  test('Rastreamento: os números da pizza "Contatos por fonte" ficam dentro do desenho', async ({ context }) => {
    await installSupabaseMock(context, 'gestor');
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/dashboard/tracking', { waitUntil: 'domcontentloaded' });
    const rotulos = page.locator('.recharts-pie-labels text, .recharts-pie text');
    await expect(rotulos.first()).toBeAttached({ timeout: 45_000 });
    const fora = await rotulos.evaluateAll((ts) =>
      ts.flatMap((t) => {
        const svg = t.closest('svg')!.getBoundingClientRect();
        const b = t.getBoundingClientRect();
        return b.left < svg.left - 0.5 || b.right > svg.right + 0.5 ? [`${t.textContent} ${Math.round(b.left)}..${Math.round(b.right)} de ${Math.round(svg.left)}..${Math.round(svg.right)}`] : [];
      }),
    );
    expect(fora).toEqual([]);
  });
});

test.describe('Documentação da API no celular (item 7)', () => {
  test('a 320 px as tabelas viram lista e nenhuma descrição fica espremida', async ({ context }) => {
    await installSupabaseMock(context, 'gerente', { sessao: false });
    const page = await context.newPage();
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto('/api', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 45_000 });
    // Antes: tabela de 3 colunas com a descrição em 78 px (10 linhas por célula).
    const celulasVisiveis = await page.locator('table td').evaluateAll((tds) => tds.filter((td) => td.getBoundingClientRect().width > 0).length);
    expect(celulasVisiveis).toBe(0);
    const estreitos = await page.locator('main li').evaluateAll((lis) =>
      lis.filter((li) => li.getBoundingClientRect().width > 0 && li.getBoundingClientRect().width < 200).length,
    );
    expect(estreitos).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  test('a 768 px continuam tabelas', async ({ context }) => {
    await installSupabaseMock(context, 'gerente', { sessao: false });
    const page = await context.newPage();
    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto('/api', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('table').first()).toBeVisible({ timeout: 45_000 });
  });
});

test('Conversas a 320 px: o título aparece inteiro, sem reticências (item 7)', async ({ context }) => {
  await installSupabaseMock(context, 'atendente');
  const page = await context.newPage();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/dashboard/conversations', { waitUntil: 'domcontentloaded' });
  const titulo = page.getByRole('heading', { level: 1, name: 'Conversas' });
  await expect(titulo).toBeVisible({ timeout: 45_000 });
  expect(await titulo.evaluate((h) => h.scrollWidth - h.clientWidth)).toBeLessThanOrEqual(0);
});

test.describe('Usuários do Admin no tablet (item 7)', () => {
  test('a 768 px vira cartão, sem coluna cortada; a 1024 px continua tabela', async ({ context }) => {
    await installSupabaseMock(context, 'superadmin');
    const page = await context.newPage();
    await page.setViewportSize({ width: 768, height: 900 });
    await page.goto('/dashboard/admin?tab=users', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1, name: 'Administração' })).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole('list', { name: 'Usuários do sistema' })).toBeVisible({ timeout: 45_000 });
    await expect(page.getByRole('table', { name: 'Usuários do sistema' })).toHaveCount(0);
    await page.setViewportSize({ width: 1024, height: 900 });
    await expect(page.getByRole('table', { name: 'Usuários do sistema' })).toBeVisible();
  });
});

test('Entrar a 360 px: "Termos de Uso" e "Política de Privacidade" não quebram nem se encostam (item 7)', async ({ context }) => {
  await installSupabaseMock(context, 'gerente', { sessao: false });
  const page = await context.newPage();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/auth', { waitUntil: 'domcontentloaded' });
  const termos = page.getByRole('link', { name: 'Termos de Uso' });
  await expect(termos).toBeVisible({ timeout: 45_000 });
  const caixas = await page.evaluate(() =>
    ['/terms-of-service', '/privacy-policy'].map((h) => Array.from(document.querySelector(`a[href="${h}"]`)!.getClientRects()).map((b) => ({ l: b.left, r: b.right, t: b.top, b: b.bottom }))),
  );
  // Cada link numa linha só.
  expect(caixas.map((c) => c.length)).toEqual([1, 1]);
  const [a, b] = [caixas[0][0], caixas[1][0]];
  const mesmaLinha = Math.abs(a.t - b.t) < 2;
  const distancia = mesmaLinha ? Math.max(b.l - a.r, a.l - b.r) : Math.max(b.t - a.b, a.t - b.b);
  expect(distancia).toBeGreaterThanOrEqual(8);
});
