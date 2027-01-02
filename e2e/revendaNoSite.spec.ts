/**
 * A Revenda no ar e desligada (entrega 1, 01/01/2027), nos três motores, no
 * computador e no celular (playwright.entrada.config.ts):
 *   - no domínio de uma marca, o login tem o nome dela, o link dos Termos DELA
 *     e nenhum "ConvoFlow" escrito;
 *   - no endereço do ConvoFlow nada mudou e o banco nem é perguntado;
 *   - só o Superadmin vê a aba Marcas, e ela diz que está desligada.
 *
 * O domínio da marca é inventado: o teste atende os pedidos dele com o mesmo
 * site montado. Backend falso, nada chega ao Supabase.
 */
import { test, expect as expectBase, type BrowserContext } from '@playwright/test';
import { installSupabaseMock } from './support/supabaseMock';

const expect = expectBase.configure({ timeout: 25_000 });
test.describe.configure({ timeout: 90_000 });

const DOMINIO = 'https://app.alfa-inventada.example';
const TERMOS = 'https://alfa-inventada.example/termos';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

async function comBanco(context: BrowserContext, respostas: Record<string, unknown>) {
  const pedidos: string[] = [];
  for (const [nome, corpo] of Object.entries(respostas)) {
    await context.route(`**/rest/v1/rpc/${nome}`, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      pedidos.push(nome);
      return route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
    });
  }
  return pedidos;
}

async function atenderDominio(context: BrowserContext, base: string) {
  await context.route(`${DOMINIO}/**`, async (route) => {
    const url = new URL(route.request().url());
    // Pedido novo, sem o Host do domínio inventado: o Firefox repassa e o servidor local recusa.
    const r = await context.request.get(new URL(url.pathname + url.search, base).toString());
    await route.fulfill({ response: r });
  });
}

test('domínio da marca: o login leva aos Termos da Revenda e não cita o ConvoFlow', async ({ context, baseURL }) => {
  await installSupabaseMock(context, 'gerente', { sessao: false });
  await comBanco(context, {
    marca_do_dominio: [{
      nome: 'Alfa Inventada', logo_path: null, logo_escuro_path: null, icone_path: null,
      cor_primaria: '#1d4ed8', cor_secundaria: '#0f172a', site_url: 'https://alfa-inventada.example', termos_url: TERMOS,
    }],
  });
  await atenderDominio(context, baseURL!);
  const page = await context.newPage();
  await page.goto(`${DOMINIO}/auth`);

  const link = page.getByTestId('termos-da-marca').getByRole('link', { name: 'Termos de Uso de Alfa Inventada' });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', TERMOS);
  await expect(page).toHaveTitle(/Alfa Inventada/);
  await expect(page.locator('body')).not.toContainText(/convoflow/i);
});

test('endereço do ConvoFlow: login de sempre, sem link de marca e sem perguntar ao banco', async ({ context }) => {
  await installSupabaseMock(context, 'gerente', { sessao: false });
  const pedidos = await comBanco(context, { marca_do_dominio: [] });
  const page = await context.newPage();
  await page.goto('/auth');
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page).toHaveTitle(/ConvoFlow/);
  await expect(page.getByTestId('termos-da-marca')).toHaveCount(0);
  expect(pedidos).toEqual([]);
});

test('Superadmin: a aba Marcas diz que a Revenda está desligada e não deixa criar', async ({ context }) => {
  await installSupabaseMock(context, 'superadmin');
  await comBanco(context, { revenda_ligada: false, revendas_pagamento: [] });
  const page = await context.newPage();
  await page.goto('/dashboard/admin?tab=marcas');
  await page.getByRole('tab', { name: /Marcas/ }).click();
  await expect(page.getByTestId('revenda-desligada')).toContainText('A Revenda está desligada');
  await expect(page.getByRole('button', { name: 'Nova Revenda' })).toBeDisabled();
  await expect(page.getByText('Preço padrão por Conta')).toHaveCount(0);
});

for (const papel of ['gerente', 'gestor', 'atendente'] as const) {
  test(`${papel}: não alcança a aba Marcas`, async ({ context }) => {
    await installSupabaseMock(context, papel);
    const pedidos = await comBanco(context, { revenda_ligada: false, revendas_pagamento: [] });
    const page = await context.newPage();
    await page.goto('/dashboard/admin?tab=marcas');
    await expect(page.getByText('Você não tem acesso a esta tela')).toBeVisible();
    await expect(page.getByRole('tab', { name: /Marcas/ })).toHaveCount(0);
    expect(pedidos).toEqual([]);
  });
}
