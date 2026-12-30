import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { installSupabaseMock } from './support/supabaseMock';

/**
 * Teclado e leitor de tela nas tarefas principais (checkup 2026-12, item 8).
 * Backend falso e dados inventados; nada sai do navegador.
 */

async function tabAte(page: Page, condicao: string, max = 80): Promise<boolean> {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate(condicao)) return true;
  }
  return false;
}

test.describe('Conversas pelo teclado', () => {
  test('Tab chega numa conversa, o foco aparece, Enter abre e a seta leva o foco junto', async ({ context }) => {
    await installSupabaseMock(context, 'gestor');
    const page = await context.newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard/conversations', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-abrir-conversa]').first().waitFor({ state: 'attached', timeout: 45_000 });

    const chegou = await tabAte(page, `!!document.activeElement?.dataset?.abrirConversa`);
    expect(chegou, 'o Tab não chegou em nenhuma conversa').toBe(true);

    const foco = page.locator(':focus');
    // O anel de foco aparece (sombra do ring) e o nome do item é falado.
    expect(await foco.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
    await expect(foco).toHaveAttribute('aria-label', /.+/);
    const primeiro = await foco.getAttribute('data-abrir-conversa');

    await page.keyboard.press('Enter');
    await expect(page.locator(`[data-abrir-conversa="${primeiro}"]`)).toHaveAttribute('aria-current', 'true');

    await page.keyboard.press('ArrowDown');
    const depois = page.locator(':focus');
    await expect(depois).toHaveAttribute('aria-current', 'true');
    expect(await depois.getAttribute('data-abrir-conversa')).not.toBe(primeiro);
  });

  // O botão que cobre o item (para o Tab) fica ao lado do "+N" dos selos: com
  // 22 px de altura o "+N" ficava abaixo do mínimo de 24 px do WCAG 2.2.
  for (const largura of [390, 1440]) {
    test(`"+N" dos selos com alvo de pelo menos 24 px, a ${largura}`, async ({ context }) => {
      await installSupabaseMock(context, 'gestor');
      const page = await context.newPage();
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto('/dashboard/conversations', { waitUntil: 'domcontentloaded' });
      await page.locator('[data-abrir-conversa]').first().waitFor({ state: 'attached', timeout: 45_000 });
      await expect(page.getByRole('button', { name: /^Ver mais \d+ desta conversa$/ }).first()).toBeVisible();
      const r = await new AxeBuilder({ page }).include('[data-conversation-id]').withRules(['target-size']).analyze();
      expect(r.violations.flatMap((v) => v.nodes.map((n) => n.html.slice(0, 120)))).toEqual([]);
    });
  }
});

test.describe('Sino de notificações no celular', () => {
  for (const largura of [320, 390]) {
    test(`a ${largura} px o painel fica inteiro na tela, Esc fecha e o foco volta ao sino`, async ({ context }) => {
      await installSupabaseMock(context, 'gestor');
      const page = await context.newPage();
      await page.setViewportSize({ width: largura, height: 800 });
      await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
      const sino = page.getByRole('button', { name: /^Notificações/ });
      await sino.click({ timeout: 45_000 });
      const painel = page.locator('[data-painel-notificacoes]');
      await expect(painel).toBeVisible();
      const caixa = await painel.boundingBox();
      expect(caixa!.x).toBeGreaterThanOrEqual(0);
      expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(largura);
      await page.keyboard.press('Escape');
      await expect(painel).toBeHidden();
      await expect(sino).toBeFocused();
    });
  }
});

/** Janelas abertas por botão comum, por menu e por linha da tabela (Gerente alcança todas). */
const ABRE_POR_BOTAO: Array<{ nome: string; caminho: string; botao: RegExp }> = [
  { nome: 'Novo Contato', caminho: '/dashboard/contacts', botao: /^Novo Contato$/ },
  { nome: 'Novo Lead', caminho: '/dashboard/funnel', botao: /^Novo Lead$/ },
  { nome: 'Configurar etapas', caminho: '/dashboard/funnel', botao: /^Configurar etapas$/ },
  { nome: 'Nova fonte', caminho: '/dashboard/tracking', botao: /^Nova fonte$/ },
  { nome: 'Novo Chatbot', caminho: '/dashboard/chatbots', botao: /^Novo Chatbot$/ },
  { nome: 'Novo Follow up', caminho: '/dashboard/followups', botao: /^Novo Follow up$/ },
  { nome: 'Conectar número', caminho: '/dashboard/whatsapp-numbers', botao: /^Conectar número$/ },
  { nome: 'Nova Conversa', caminho: '/dashboard/conversations', botao: /^Nova Conversa$/ },
  { nome: 'Relatórios das campanhas', caminho: '/dashboard/campaigns', botao: /^Relatórios$/ },
];

test.describe('Janela fechou: o foco volta para onde estava', () => {
  for (const j of ABRE_POR_BOTAO) {
    test(`${j.nome}: Esc devolve o foco ao botão`, async ({ context }) => {
      await installSupabaseMock(context, 'gerente');
      const page = await context.newPage();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(j.caminho, { waitUntil: 'domcontentloaded' });
      const botao = page.locator('main').getByRole('button', { name: j.botao }).first();
      await botao.waitFor({ timeout: 45_000 });
      await botao.focus();
      await page.keyboard.press('Enter');
      const janela = page.locator('[role="dialog"]').last();
      await expect(janela).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator('[role="dialog"]')).toHaveCount(0);
      await expect(botao).toBeFocused();
    });
  }

  test('aberta por um item de menu (Ver detalhes da campanha): volta ao botão do menu', async ({ context }) => {
    await installSupabaseMock(context, 'gerente');
    const page = await context.newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard/campaigns', { waitUntil: 'domcontentloaded' });
    const menu = page.getByRole('button', { name: /^Mais ações da campanha/ }).first();
    await menu.waitFor({ timeout: 45_000 });
    await menu.focus();
    await page.keyboard.press('Enter');
    await page.getByRole('menuitem', { name: 'Ver detalhes' }).press('Enter');
    await expect(page.locator('[role="dialog"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    await expect(menu).toBeFocused();
  });
});

test.describe('Janelas largas no celular (T07)', () => {
  for (const largura of [320, 390]) {
    test(`a ${largura} px, Detalhes e Relatórios da campanha não rolam de lado`, async ({ context }) => {
      await installSupabaseMock(context, 'gerente');
      const page = await context.newPage();
      await page.setViewportSize({ width: largura, height: 800 });
      await page.goto('/dashboard/campaigns', { waitUntil: 'domcontentloaded' });
      const medir = () =>
        page.locator('[role="dialog"]').evaluate((el) => ({ rola: el.scrollWidth - el.clientWidth, largura: el.getBoundingClientRect().width }));

      await page.locator('main').getByRole('button', { name: /^Relatórios$/ }).first().click({ timeout: 45_000 });
      await expect(page.locator('[role="dialog"]')).toBeVisible();
      await page.waitForTimeout(400);
      const r = await medir();
      expect(r.rola, 'Relatórios rola de lado').toBeLessThanOrEqual(1);
      expect(r.largura).toBeLessThanOrEqual(largura);
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: /^Mais ações da campanha/ }).first().click();
      await page.getByRole('menuitem', { name: 'Ver detalhes' }).click();
      await expect(page.locator('[role="dialog"]')).toBeVisible();
      await page.waitForTimeout(400);
      const d = await medir();
      expect(d.rola, 'Detalhes rola de lado').toBeLessThanOrEqual(1);
    });
  }
});

test.describe('Avisos não cobrem os controles da conversa', () => {
  for (const tamanho of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
    test(`a ${tamanho.width} px, o aviso de erro fica longe de Voltar, campo, clipe e microfone`, async ({ context }) => {
      await installSupabaseMock(context, 'gestor');
      const page = await context.newPage();
      await page.setViewportSize(tamanho);
      await page.goto('/dashboard/conversations', { waitUntil: 'domcontentloaded' });
      await page.locator('[data-conversation-id]').first().click({ timeout: 45_000 });
      const campo = page.getByRole('textbox', { name: /mensagem/i }).last();
      await campo.fill('Olá, tudo bem?');
      await page.keyboard.press('Enter');
      // O backend falso não confirma o envio: aparece "A mensagem não foi enviada".
      const aviso = page.locator('[data-sonner-toast], [role="status"][data-state="open"], li[data-radix-collection-item]').first();
      await expect(aviso).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(500);
      const caixa = (await aviso.boundingBox())!;
      const controles = [
        page.getByRole('button', { name: 'Voltar' }),
        campo,
        page.getByRole('button', { name: 'Anexar arquivo ou localização' }),
        page.getByRole('button', { name: 'Gravar áudio' }),
      ];
      for (const c of controles) {
        if (!(await c.count()) || !(await c.first().isVisible())) continue;
        const b = (await c.first().boundingBox())!;
        const cruza = caixa.x < b.x + b.width && b.x < caixa.x + caixa.width && caixa.y < b.y + b.height && b.y < caixa.y + caixa.height;
        expect(cruza, `aviso cobre ${await c.first().getAttribute('aria-label') ?? 'o campo'}`).toBe(false);
      }
    });
  }
});

test.describe('Leitor de tela e teclado nas telas com gráfico, barra e exemplo (T39)', () => {
  const REGRAS = ['scrollable-region-focusable', 'aria-progressbar-name', 'svg-img-alt', 'aria-hidden-focus', 'button-name', 'aria-toggle-field-name'];
  const telas: Array<{ papel: 'gestor' | 'gerente' | null; caminho: string; espera: string }> = [
    { papel: 'gestor', caminho: '/dashboard', espera: 'main h1' },
    { papel: 'gestor', caminho: '/dashboard/tracking', espera: 'main h1' },
    { papel: 'gerente', caminho: '/dashboard/campaigns', espera: 'main h1' },
    { papel: null, caminho: '/api', espera: 'h1' },
  ];
  for (const t of telas) {
    test(`${t.caminho}: sem barra sem nome, área que rola fora do Tab ou fatia sem texto`, async ({ context }) => {
      if (t.papel) await installSupabaseMock(context, t.papel);
      const page = await context.newPage();
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(t.caminho, { waitUntil: 'domcontentloaded' });
      await expect(page.locator(t.espera).first()).toBeVisible({ timeout: 45_000 });
      await page.waitForTimeout(1500);
      const r = await new AxeBuilder({ page }).withRules(REGRAS).analyze();
      const achados = r.violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(' ')}`));
      expect(achados).toEqual([]);
    });
  }
});

test.describe('Pular para o conteúdo (item 8)', () => {
  for (const t of [
    { papel: 'gestor' as const, caminho: '/dashboard/contacts' },
    { papel: null, caminho: '/' },
  ]) {
    test(`${t.caminho}: o primeiro Tab é "Pular para o conteúdo" e Enter leva o foco ao conteúdo`, async ({ context }) => {
      if (t.papel) await installSupabaseMock(context, t.papel);
      const page = await context.newPage();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(t.caminho, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 45_000 });
      await page.keyboard.press('Tab');
      const pular = page.getByRole('link', { name: 'Pular para o conteúdo' });
      await expect(pular).toBeFocused();
      await expect(pular).toBeInViewport();
      await page.keyboard.press('Enter');
      await expect(page.locator('main#conteudo')).toBeFocused();
    });
  }
});

test.describe('Números dos eixos dos gráficos no tema escuro (T12)', () => {
  // O recharts escreve fill="#666" em cada número; a classe do eixo não chegava
  // lá e, no escuro, o contraste ficava em 2,85.
  test('Rastreamento: contraste de pelo menos 4,5', async ({ context }) => {
    await installSupabaseMock(context, 'gestor');
    await context.addInitScript(() => window.localStorage.setItem('theme', 'dark'));
    const page = await context.newPage();
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard/tracking', { waitUntil: 'domcontentloaded' });
    const numero = page.locator('.recharts-cartesian-axis-tick-value').first();
    await numero.waitFor({ state: 'attached', timeout: 45_000 });
    await numero.scrollIntoViewIfNeeded();
    const contraste = await numero.evaluate((t) => {
      const lum = (c: string) => {
        const [r, g, b] = (c.match(/\d+(\.\d+)?/g) ?? ['0', '0', '0']).slice(0, 3).map(Number).map((v) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      let fundo = 'rgb(0, 0, 0)';
      for (let e: Element | null = t; e; e = e.parentElement) {
        if (e instanceof SVGElement) continue;
        const bg = getComputedStyle(e).backgroundColor;
        if (bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) { fundo = bg; break; }
      }
      const a = lum(getComputedStyle(t).fill);
      const b = lum(fundo);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    expect(contraste).toBeGreaterThanOrEqual(4.5);
  });
});

test.describe('Movimento reduzido (item 8)', () => {
  test('na página inicial nada fica invisível, sem precisar rolar', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 45_000 });
    await page.waitForTimeout(1200);
    const escondidos = await page.evaluate(() => {
      const fora: string[] = [];
      for (const el of Array.from(document.querySelectorAll('section *, footer *'))) {
        const texto = (el as HTMLElement).innerText?.trim();
        if (!texto) continue;
        let n: Element | null = el;
        let opacidade = 1;
        while (n) {
          opacidade *= Number(getComputedStyle(n).opacity);
          n = n.parentElement;
        }
        if (opacidade < 0.5 && el.children.length === 0) fora.push(texto.slice(0, 40));
      }
      return fora;
    });
    expect(escondidos).toEqual([]);
    // O destaque do título já vem cheio (fundo escuro atrás do texto lima).
    const fundo = await page.locator('h1 span').first().evaluate((el) => getComputedStyle(el).backgroundSize);
    expect(fundo).toBe('100% 100%');
    await context.close();
  });
});

test.describe('Nomes lidos pelo leitor de tela em português (T38)', () => {
  // Rótulos que as bibliotecas trazem em inglês e já apareceram aqui.
  const INGLES = /^(Notifications|Suggestions|Control Panel|Zoom In|Zoom Out|Fit View|Toggle Interactivity|Mini Map|Handle|More|breadcrumb|pagination)\b/;
  const nomesEmIngles = (page: import('@playwright/test').Page) =>
    page.evaluate((fonte) => {
      const re = new RegExp(fonte);
      const out: string[] = [];
      for (const el of Array.from(document.querySelectorAll('[aria-label], [title], .sr-only'))) {
        for (const v of [el.getAttribute('aria-label'), el.getAttribute('title'), el.classList.contains('sr-only') ? el.textContent : null]) {
          if (v && re.test(v.trim())) out.push(v.trim());
        }
      }
      return [...new Set(out)];
    }, INGLES.source);

  test('Dashboard e busca Ctrl+K', async ({ context }) => {
    await installSupabaseMock(context, 'gerente');
    const page = await context.newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible({ timeout: 45_000 });
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(await nomesEmIngles(page)).toEqual([]);
  });

  test('construtor de chatbot', async ({ context }) => {
    await installSupabaseMock(context, 'gerente');
    const page = await context.newPage();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard/chatbots/aaaaaaaa-0000-4000-8000-000000000001/builder', { waitUntil: 'domcontentloaded' });
    await page.locator('.react-flow__node').first().waitFor({ timeout: 45_000 });
    expect(await nomesEmIngles(page)).toEqual([]);
    await expect(page.getByRole('button', { name: 'Aproximar' })).toBeVisible();
  });
});

test.describe('Um título principal (h1) por tela (T30)', () => {
  const PUBLICAS = ['/auth', '/cadastro', '/definir-senha', '/terms-of-service', '/privacy-policy', '/exclusao-de-dados'];
  for (const caminho of PUBLICAS) {
    test(`sem sessão: ${caminho}`, async ({ context }) => {
      await installSupabaseMock(context, 'gerente', { sessao: false });
      const page = await context.newPage();
      await page.goto(caminho, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1')).toHaveCount(1, { timeout: 45_000 });
    });
  }

  const DO_PAINEL: [Parameters<typeof installSupabaseMock>[1], string][] = [
    ['gestor', '/dashboard/profile'],
    ['gerente', '/dashboard/chatbots/aaaaaaaa-0000-4000-8000-000000000001/builder'],
    ['superadmin', '/dashboard/contacts'],
    ['gerente', '/dashboard/settings?tab=profile'],
  ];
  for (const [papel, caminho] of DO_PAINEL) {
    test(`${papel}: ${caminho}`, async ({ context }) => {
      await installSupabaseMock(context, papel);
      const page = await context.newPage();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(caminho, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main')).toBeVisible({ timeout: 45_000 });
      await expect(page.locator('h1')).toHaveCount(1, { timeout: 45_000 });
    });
  }
});

test('Título da aba muda com a tela (T22)', async ({ context }) => {
  await installSupabaseMock(context, 'gerente');
  const page = await context.newPage();
  await page.goto('/dashboard/contacts', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle('Contatos · ConvoFlow', { timeout: 45_000 });
  await page.getByRole('link', { name: 'Funil de Vendas' }).first().click();
  await expect(page).toHaveTitle('Funil de Vendas · ConvoFlow');
});
