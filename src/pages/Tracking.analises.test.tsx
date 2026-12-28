import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

// Checkup 2026-12, lote C: a aba Análises (filtros avançados, Exportar e os
// gráficos "em tempo real") nunca carregava e saiu. Ela nunca teve endereço
// próprio, então um link antigo para ela tem de abrir o Resumo.

vi.mock('@/components/shared/PageHeader', () => ({
  PageHeader: ({ title, actions }: { title: string; actions?: React.ReactNode }) => (
    <div>
      <h1>{title}</h1>
      {actions}
    </div>
  ),
}));
vi.mock('@/components/tracking/TrackingDashboard', () => ({
  TrackingDashboard: () => <div data-testid="resumo">resumo</div>,
}));
vi.mock('@/components/tracking/TrackingFilters', () => ({ TrackingFilters: () => null }));
vi.mock('@/components/tracking/TrafficSourceConfig', () => ({
  TrafficSourceConfig: () => <div data-testid="fontes">fontes</div>,
}));

import Tracking from './Tracking';

function abrir(endereco: string) {
  return render(
    <MemoryRouter initialEntries={[endereco]}>
      <Tracking />
    </MemoryRouter>,
  );
}

describe('Rastreamento sem a aba Análises', () => {
  it('mostra só as abas Resumo e Fontes, sem Exportar nem filtros avançados', () => {
    abrir('/dashboard/tracking');
    const abas = within(screen.getByRole('tablist')).getAllByRole('tab');
    expect(abas.map((a) => a.textContent?.trim())).toEqual(['Resumo', 'Fontes']);
    expect(screen.queryByRole('tab', { name: /Análises/ })).toBeNull();
    expect(screen.queryByText(/Exportar/)).toBeNull();
    expect(screen.queryByText(/Filtros avançados/i)).toBeNull();
  });

  it.each([
    '/dashboard/tracking?tab=analytics',
    '/dashboard/tracking?aba=analises',
    '/dashboard/tracking#analytics',
  ])('o link antigo %s abre o Resumo', (endereco) => {
    abrir(endereco);
    expect(screen.getByRole('tab', { name: /Resumo/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('resumo')).toBeInTheDocument();
  });
});
