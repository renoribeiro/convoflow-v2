/**
 * Conta de cliente de Revenda nunca é cobrada pelo ConvoFlow: nem cartão, nem
 * boleto. As duas funções que abrem cobrança recusam ANTES de criar o Stripe.
 */
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MSG_CONTA_DE_REVENDA } from '../../../supabase/functions/_shared/boleto.ts';

const fonte = (nome: string) => fs.readFileSync(`supabase/functions/${nome}/index.ts`, 'utf8').replace(/\r\n/g, '\n');

describe('Conta de Revenda não abre cobrança', () => {
  it.each(['cobranca-boleto', 'create-checkout-session'])('%s lê revenda_id e recusa antes do Stripe', (nome) => {
    const s = fonte(nome);
    expect(s).toMatch(/\.from\("tenants"\)\s*\.select\("[^"]*\brevenda_id\b[^"]*"\)/);
    const recusa = s.search(/if \((conta|tenant)\.revenda_id\)/);
    expect(recusa).toBeGreaterThan(0);
    expect(s.slice(recusa, recusa + 500)).toContain('"conta_de_revenda"');
    expect(recusa).toBeLessThan(s.indexOf('new Stripe('));
  });

  it('o boleto não aparece como liberado na tela dela', () => {
    expect(fonte('cobranca-boleto')).toMatch(/const liberado = !conta\.revenda_id &&/);
  });

  it('a frase não fala em ConvoFlow', () => {
    expect(MSG_CONTA_DE_REVENDA).not.toMatch(/ConvoFlow/i);
  });
});
