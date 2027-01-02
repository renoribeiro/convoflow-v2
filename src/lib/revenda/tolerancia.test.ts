/**
 * A conta dos dias de atraso da Revenda (F5). Os mesmos casos de
 * docs/teste_revenda_bloqueio.sql (grupos F e T), que provam o lado do banco.
 */
import { describe, expect, it } from 'vitest';
import {
  avisoDoDia,
  diaDoBloqueio,
  diasDeAtraso,
  hojeEmFortaleza,
  revendaBloqueia,
  TOLERANCIA_DIAS,
} from './tolerancia';
import { resolveTenantAccess } from '@/lib/access/tenantAccess';

const em = (iso: string) => new Date(iso);

describe('dia de atraso, no horário de Fortaleza', () => {
  it('23h59 em Fortaleza (02h59 em UTC) ainda é o dia anterior', () => {
    expect(hojeEmFortaleza(em('2026-12-01T02:59:59Z'))).toBe('2026-11-30');
    expect(diasDeAtraso('2026-11-23', em('2026-12-01T02:59:59Z'))).toBe(7);
    expect(revendaBloqueia('em_atraso', '2026-11-23', em('2026-12-01T02:59:59Z'))).toBe(false);
  });

  it('meia noite em Fortaleza (03h00 em UTC) vira o dia 8 e trava', () => {
    expect(diasDeAtraso('2026-11-23', em('2026-12-01T03:00:00Z'))).toBe(8);
    expect(revendaBloqueia('em_atraso', '2026-11-23', em('2026-12-01T03:00:00Z'))).toBe(true);
  });

  it('dia 0 e dia 7 liberam; dia 8 trava; tolerância de 7', () => {
    const agora = em('2026-11-27T15:00:00Z');
    expect(TOLERANCIA_DIAS).toBe(7);
    expect(revendaBloqueia('em_atraso', '2026-11-27', agora)).toBe(false);
    expect(revendaBloqueia('em_atraso', '2026-11-20', agora)).toBe(false);
    expect(revendaBloqueia('em_atraso', '2026-11-19', agora)).toBe(true);
    expect(revendaBloqueia('em_atraso', '2026-10-01', agora)).toBe(true);
  });

  it('em dia, sem data ou com data estranha nunca trava', () => {
    expect(revendaBloqueia('em_dia', '2026-01-01')).toBe(false);
    expect(revendaBloqueia('em_atraso', null)).toBe(false);
    expect(revendaBloqueia('em_atraso', 'ontem')).toBe(false);
    expect(revendaBloqueia(undefined, '2026-01-01')).toBe(false);
  });

  it('o dia do bloqueio é o dia 8, atravessando o mês', () => {
    expect(diaDoBloqueio('2026-11-27')).toBe('2026-12-05');
    expect(diaDoBloqueio('2026-02-25')).toBe('2026-03-05');
    expect(diaDoBloqueio('xx')).toBeNull();
  });
});

describe('o aviso do dia', () => {
  it.each([
    [0, null], [1, 1], [2, 1], [4, 1], [5, 5], [6, 5], [7, 7], [8, null], [30, null], [null, null],
  ])('dia %s: aviso %s', (dia, aviso) => {
    expect(avisoDoDia(dia as number | null)).toBe(aviso);
  });
});

describe('a regra de acesso com a Revenda (espelho de conta_acesso)', () => {
  const agora = em('2026-11-27T15:00:00Z');
  const conta = { kind: 'account', manual_access_granted: true };

  it('sem Revenda ou Revenda em dia: igual a antes', () => {
    expect(resolveTenantAccess(conta, null)).toEqual({ unlocked: true, source: 'manual' });
    expect(resolveTenantAccess(conta, null, [], agora, { pagamento_situacao: 'em_dia' })).toEqual({ unlocked: true, source: 'manual' });
  });

  it('dia 7 libera, dia 8 trava, também a Conta paga', () => {
    expect(resolveTenantAccess(conta, null, [], agora, { pagamento_situacao: 'em_atraso', em_atraso_desde: '2026-11-20' }))
      .toEqual({ unlocked: true, source: 'manual' });
    expect(resolveTenantAccess(conta, null, [], agora, { pagamento_situacao: 'em_atraso', em_atraso_desde: '2026-11-19' }))
      .toEqual({ unlocked: false, source: 'locked' });
    expect(
      resolveTenantAccess({ kind: 'account', subscription_status: 'active' }, null,
        [], agora, { pagamento_situacao: 'em_atraso', em_atraso_desde: '2026-11-19' }),
    ).toEqual({ unlocked: false, source: 'locked' });
  });

  it('a Revenda nunca libera quem a regra de hoje tranca', () => {
    expect(resolveTenantAccess({ kind: 'account', subscription_status: 'canceled' }, null, [], agora, { pagamento_situacao: 'em_dia' }))
      .toEqual({ unlocked: false, source: 'locked' });
  });

  it('Loja herda da Conta e da Revenda dela', () => {
    const loja = { kind: 'store', parent_tenant_id: 'conta' };
    expect(resolveTenantAccess(loja, conta, [], agora, { pagamento_situacao: 'em_atraso', em_atraso_desde: '2026-11-01' }))
      .toEqual({ unlocked: false, source: 'locked' });
  });
});
