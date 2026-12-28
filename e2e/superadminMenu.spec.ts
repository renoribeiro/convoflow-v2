import { test, expect } from '@playwright/test';
import { installSupabaseMock } from './support/supabaseMock';

/**
 * T13 do checkup 2026-12: oito itens do menu do Superadmin levavam só ao aviso
 * "Exclusivo para Lojas". Saem do menu e da busca (Ctrl+K); o endereço direto
 * continua mostrando o aviso, com o caminho para o Dashboard e a Administração.
 */
const SO_DE_LOJA = ['Conversas', 'Contatos', 'Funil', 'Chatbots', 'Campanhas', 'Follow ups', 'Automação', 'Números de WhatsApp'];

test('superadmin: as telas só de Loja saem do menu e da busca; o link direto explica', async ({ context }) => {
  await installSupabaseMock(context, 'superadmin');
  const page = await context.newPage();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  const menu = page.locator('nav', { has: page.getByRole('link', { name: 'Administração' }) }).first();
  await expect(menu.getByRole('link', { name: /Administração/ }).first()).toBeVisible({ timeout: 45_000 });
  for (const nome of SO_DE_LOJA) {
    await expect(menu.getByRole('link', { name: new RegExp(`^${nome}$`) })).toHaveCount(0);
  }

  await page.keyboard.press('Control+k');
  const busca = page.getByRole('dialog');
  await expect(busca).toBeVisible();
  await page.keyboard.type('Conversas');
  await page.waitForTimeout(400);
  await expect(busca.getByRole('option', { name: /^Conversas$/ })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.goto('/dashboard/conversations', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Exclusivo para Lojas')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole('button', { name: 'Ir para o Dashboard' })).toBeVisible();
});
