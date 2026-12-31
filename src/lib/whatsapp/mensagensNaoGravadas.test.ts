import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { FRASE_DO_MOTIVO, fraseDoMotivo } from './mensagensNaoGravadas';

const ler = (p: string) => readFileSync(resolve(__dirname, '../../..', p), 'utf8');

/** Todo motivo que um webhook pode gravar em public.mensagens_ignoradas. */
function motivosDoServidor(): Set<string> {
  const motivos = new Set<string>();
  const webhooks = [
    'supabase/functions/evolution-webhook/index.ts',
    'supabase/functions/waha-webhook/index.ts',
    'supabase/functions/meta-webhook/index.ts',
  ].map(ler).join('\n');
  for (const m of webhooks.matchAll(/rastro\('([a-z_]+)'/g)) motivos.add(m[1] ?? '');
  for (const m of webhooks.matchAll(/motivo: '([a-z_]+)'/g)) motivos.add(m[1] ?? '');
  // Os motivos que vêm das regras de endereço (rastro(destino.motivo) e afins).
  const evolution = ler('supabase/functions/_shared/evolution-remetente.ts');
  const uniao = evolution.match(/export type MotivoParaIgnorar =([^;]+);/)?.[1] ?? '';
  for (const m of uniao.matchAll(/'([a-z_]+)'/g)) motivos.add(m[1] ?? '');
  const waha = ler('supabase/functions/_shared/waha-remetente.ts');
  for (const m of waha.matchAll(/motivo: '([a-z_]+)'/g)) motivos.add(m[1] ?? '');
  return motivos;
}

describe('cartão "Mensagens não gravadas"', () => {
  it('acha os motivos no código dos webhooks (a busca funciona)', () => {
    const motivos = motivosDoServidor();
    expect(motivos.has('lid_sem_telefone')).toBe(true);
    expect(motivos.has('alt_do_proprio_numero')).toBe(true);
    expect(motivos.has('meta_sem_telefone')).toBe(true);
    expect(motivos.has('eco_do_celular')).toBe(true);
    expect(motivos.size).toBeGreaterThan(10);
  });

  it('todo motivo que o servidor grava tem uma frase em português', () => {
    const semFrase = [...motivosDoServidor()].filter((m) => !(m in FRASE_DO_MOTIVO));
    expect(semFrase).toEqual([]);
  });

  it('motivo desconhecido aparece com o código, nunca some', () => {
    expect(fraseDoMotivo('motivo_que_nao_existe')).toBe('motivo_que_nao_existe');
  });

  it('nenhuma frase tem hífen ou travessão', () => {
    for (const frase of Object.values(FRASE_DO_MOTIVO)) expect(frase).not.toMatch(/[-–—]/);
  });
});
