/**
 * Textos que prometiam o que o sistema não faz (checkup 2026-12, item 6).
 *
 * - C22: ninguém da Conta troca o email de login; só o ConvoFlow.
 * - C23: a tela só aumenta as Lojas extras; reduzir é pelo email.
 * - C26: com a Conta bloqueada o sistema não abre para ninguém; quem resolve é
 *   o Gerente, na tela de bloqueio (Gestor e Atendente não chegam à Assinatura).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { checkCapacityFits } from '../../../supabase/functions/_shared/store-slots';
import { FEATURE_HELP } from './featureHelp';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PERFIL = fs.readFileSync(path.join(RAIZ, 'src/components/settings/ProfileSettings.tsx'), 'utf8');

const textoDe = (chave: string) => {
  const e = FEATURE_HELP[chave];
  expect(e, chave).toBeTruthy();
  return JSON.stringify(e);
};

describe('textos da assinatura e do perfil', () => {
  it('C22: o email de login se troca pelo contato do ConvoFlow, não com a Conta', () => {
    expect(PERFIL).toContain('Para trocar, escreva para contato@convoflow.com.br.');
    expect(PERFIL).not.toContain('fale com quem administra a sua Conta');
    expect(textoDe('page:settings-profile')).toContain('Para trocar, escreva para contato@convoflow.com.br.');
  });

  it('C23: reduzir Lojas extras é pelo email, na ajuda e na recusa do servidor', () => {
    const assinatura = textoDe('page:settings-subscription');
    expect(assinatura).not.toContain('Exclua a Loja primeiro');
    expect(assinatura).toContain('Para reduzir as Lojas extras, escreva para contato@convoflow.com.br.');
    const recusa = checkCapacityFits(0, 1, 3);
    expect(recusa.ok).toBe(false);
    if (!recusa.ok) expect(recusa.error).toContain('Para reduzir as Lojas extras, escreva para contato@convoflow.com.br.');
  });

  it('C25: gerar outro boleto não empurra o bloqueio', () => {
    const boleto = textoDe('page:boleto');
    expect(boleto).toContain('O dia do bloqueio não muda');
    expect(boleto).not.toContain('com mais 5 dias, para a mesma mensalidade');
  });

  it('C26: bloqueada, a Conta não abre para ninguém; o Gerente resolve na tela de bloqueio', () => {
    const paywall = textoDe('page:paywall');
    expect(paywall).not.toContain('Dá para ler o que está no sistema');
    expect(paywall).toContain('o sistema não abre para ninguém');
    expect(textoDe('page:funnel')).toContain('na tela de bloqueio que o Gerente vê');
  });
});
