import { test, expect as expectBase, type BrowserContext, type Page, type Route } from '@playwright/test';
import { installSupabaseMock, IDS, type MockRole } from './support/supabaseMock';

/**
 * Agentes de IA, fase 1 (2026-12-09), no navegador.
 *
 * Chave DESLIGADA (o padrão do backend falso: agentes_ia_liberado não devolve
 * true): o menu não tem "Agentes de IA" e o endereço volta ao Dashboard, sem
 * "Você não tem acesso" (a pessoa nem fica sabendo da tela).
 *
 * Chave LIGADA (agentes_ia_liberado devolve true): o menu tem o item, a página
 * mostra os cartões, "Criar novo agente" abre o painel de passos na mesma
 * página, e o passo "Testar e ligar" diz que a IA ainda não foi escolhida, com
 * o botão Ligar travado. O Atendente vê, sem botão de criar.
 *
 * Backend falso (e2e/support/supabaseMock.ts): nada chega ao Supabase.
 *
 * COMO RODAR
 *   npx playwright test e2e/agentesIa.spec.ts
 */

test.use({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
const expect = expectBase.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
};
const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });

const agora = new Date().toISOString();
const AGENTE = {
  id: 'aaaaaaaa-0000-4000-8000-000000000301',
  tenant_id: IDS.tenant,
  nome: 'Ana',
  funcao: 'atendimento',
  tom: 'amigavel',
  ligado: false,
  instancias: [IDS.instance],
  horario: { modo: 'sempre' },
  passagem: {},
  followup_ligado: false,
  followup_sequencia_id: null,
  criado_por: null,
  created_at: agora,
  updated_at: agora,
};

/** Liga (ou deixa desligada) a liberação e fixa as linhas das tabelas da tela. */
async function preparar(context: BrowserContext, papel: MockRole, liberada: boolean): Promise<Page> {
  await installSupabaseMock(context, papel);
  await context.route(/\/rest\/v1\/rpc\/agentes_ia_liberado/, (route) =>
    route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS }) : json(route, liberada),
  );
  await context.route(/\/rest\/v1\/agentes_ia(\?|$)/, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (req.method() !== 'GET') return route.fallback();
    return json(route, [AGENTE]);
  });
  await context.route(/\/rest\/v1\/agentes_ia_conhecimento(\?|$)/, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (req.method() !== 'GET') return route.fallback();
    return json(route, [
      { id: 'aaaaaaaa-0000-4000-8000-000000000311', agente_id: AGENTE.id, tenant_id: IDS.tenant, tipo: 'texto', titulo: null, conteudo: 'Abrimos de segunda a sábado.', caracteres: 6200, arquivo_nome: null, arquivo_tipo: null, arquivo_caminho: null, arquivo_bytes: null, criado_por: null, created_at: agora, updated_at: agora },
    ]);
  });
  return context.newPage();
}

const menu = (page: Page) => page.locator('nav').filter({ has: page.locator('a[href="/dashboard/help"]') }).first();

test.describe('chave desligada', () => {
  for (const papel of ['gestor', 'gerente', 'atendente'] as MockRole[]) {
    test(`${papel}: sem item no menu e o endereço volta ao Dashboard`, async ({ context }) => {
      const page = await preparar(context, papel, false);
      await page.goto('/dashboard');
      await expect(menu(page).locator('a[href="/dashboard/help"]')).toBeVisible();
      await expect(menu(page).locator('a[href="/dashboard/ai-agents"]')).toHaveCount(0);

      await page.goto('/dashboard/ai-agents');
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByTestId('sem-acesso')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Agentes de IA' })).toHaveCount(0);
    });
  }
});

test.describe('chave ligada', () => {
  test('gestor: menu, cartões, criar novo agente e os seis passos', async ({ context }) => {
    const page = await preparar(context, 'gestor', true);
    await page.goto('/dashboard');
    await menu(page).locator('a[href="/dashboard/ai-agents"]').click();
    await expect(page).toHaveURL(/\/dashboard\/ai-agents$/);
    await expect(page.getByRole('heading', { name: 'Agentes de IA', level: 1 })).toBeVisible();

    const cartao = page.getByTestId('cartao-do-agente');
    await expect(cartao).toHaveCount(1);
    await expect(cartao.getByText('Ana')).toBeVisible();
    await expect(cartao.getByText('Desligado')).toBeVisible();

    // Criar novo: o painel abre na mesma página, só o passo 1 liberado.
    await page.getByRole('button', { name: 'Criar novo agente' }).first().click();
    const painel = page.getByTestId('painel-do-agente');
    await expect(painel).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard\/ai-agents$/);
    const passos = painel.getByRole('navigation', { name: 'Passos do agente' });
    await expect(passos.getByRole('button', { name: /Quem é/ })).toBeEnabled();
    for (const nome of [/O que ele sabe/, /Aprender com a equipe/, /Onde e quando/, /Follow up/, /Testar e ligar/]) {
      await expect(passos.getByRole('button', { name: nome })).toBeDisabled();
    }
    await expect(painel.getByRole('textbox', { name: 'Nome do agente' })).toBeVisible();
    await expect(painel.getByRole('button', { name: 'Criar agente' })).toBeVisible();
    await painel.getByRole('button', { name: 'Fechar o painel do agente' }).click();

    // Agente salvo: todos os passos abrem.
    await cartao.getByRole('button', { name: /Editar o agente Ana/ }).click();
    await expect(painel).toBeVisible();
    await passos.getByRole('button', { name: /O que ele sabe/ }).click();
    await expect(page.getByTestId('contador-de-paginas')).toContainText('3 de 30 páginas usadas');

    await passos.getByRole('button', { name: /Aprender com a equipe/ }).click();
    await expect(page.getByTestId('passo-em-breve')).toContainText('Em breve');

    await passos.getByRole('button', { name: /Onde e quando/ }).click();
    await expect(painel.getByText('Fica salvo, mas só começa a valer quando o agente for ligado.')).toBeVisible();

    await passos.getByRole('button', { name: /Testar e ligar/ }).click();
    await expect(page.getByTestId('ia-nao-escolhida')).toContainText('A IA ainda não foi escolhida');
    await expect(page.getByTestId('botao-ligar')).toBeDisabled();
  });

  test('atendente: vê os agentes, sem criar nem salvar', async ({ context }) => {
    const page = await preparar(context, 'atendente', true);
    await page.goto('/dashboard/ai-agents');
    await expect(page.getByRole('heading', { name: 'Agentes de IA', level: 1 })).toBeVisible();
    await expect(page.getByTestId('cartao-do-agente')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Criar novo agente' })).toHaveCount(0);

    await page.getByRole('button', { name: /Ver o agente Ana/ }).click();
    const painel = page.getByTestId('painel-do-agente');
    await expect(painel.getByRole('textbox', { name: 'Nome do agente' })).toBeDisabled();
    await expect(painel.getByRole('button', { name: /^Salvar$/ })).toHaveCount(0);
    await expect(painel.getByRole('button', { name: 'Apagar agente' })).toHaveCount(0);
  });
});

test.describe('celular', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('gestor: o painel de passos cabe na tela, sem rolagem lateral, em todos os passos', async ({ context }) => {
    const page = await preparar(context, 'gestor', true);
    await page.goto('/dashboard/ai-agents');
    await page.getByRole('button', { name: /Editar o agente Ana/ }).click();
    const passos = page.getByTestId('painel-do-agente').getByRole('navigation', { name: 'Passos do agente' });
    for (const nome of [/Quem é/, /O que ele sabe/, /Aprender com a equipe/, /Onde e quando/, /Follow up/, /Testar e ligar/]) {
      await passos.getByRole('button', { name: nome }).click();
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(sobra, String(nome)).toBeLessThanOrEqual(0);
    }
  });
});
