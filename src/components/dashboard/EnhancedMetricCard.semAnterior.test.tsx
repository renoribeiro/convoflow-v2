import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EnhancedMetricCard } from './EnhancedMetricCard';
import { variacaoPct } from '@/lib/dashboard/variacao';
import type { KpiMetric } from '@/hooks/useDashboardKpis';

// Checkup C18: com o período anterior em zero a seta dizia +100% (número fixo
// no código), e a dica do período dizia que valia para todos os cartões.

function metrica(atual: number, anterior: number): KpiMetric {
  return { value: atual, previousValue: anterior, deltaPct: variacaoPct(atual, anterior), sparkline: [], loading: false, falhou: false, tentarDeNovo: () => {}, tentando: false };
}

function cartao(m: KpiMetric) {
  return render(
    <MemoryRouter>
      <EnhancedMetricCard title="Novos Contatos" value={String(m.value)} icon={<span />} metric={m} />
    </MemoryRouter>,
  );
}

describe('variação dos cartões do Dashboard', () => {
  it('sem nada no período anterior não inventa porcentagem', () => {
    expect(variacaoPct(7, 0)).toBeNull();
    expect(variacaoPct(0, 0)).toBeNull();
    expect(variacaoPct(15, 10)).toBe(50);
    expect(variacaoPct(5, 10)).toBe(-50);
  });

  it('o cartão diz "sem dados no período anterior" no lugar de +100%', () => {
    cartao(metrica(7, 0));
    expect(screen.getByText('sem dados no período anterior')).toBeInTheDocument();
    expect(screen.queryByText(/100%/)).toBeNull();
    expect(screen.queryByText('vs período anterior')).toBeNull();
  });

  it('com período anterior, mostra a seta normal', () => {
    cartao(metrica(15, 10));
    expect(screen.getByText('vs período anterior')).toBeInTheDocument();
    expect(screen.queryByText('sem dados no período anterior')).toBeNull();
  });

  it('a dica do período não diz que vale para todos os cartões', () => {
    const fonte = readFileSync(resolve(__dirname, 'DashboardHeader.tsx'), 'utf8');
    expect(fonte).not.toContain('Vale para os cartões');
    expect(fonte).toContain('Conversas Ativas e Taxa de Conversão mostram o momento atual');
  });
});
