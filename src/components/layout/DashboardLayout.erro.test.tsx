import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

/**
 * A leitura da Conta/Loja falhou (checkup 2026-12, lote B): sem ela cada tela
 * mostrava listas vazias e configurações no padrão. O layout mostra o erro no
 * lugar da tela, com Tentar de novo.
 */

const { estado } = vi.hoisted(() => ({
  estado: {
    tenant: null as { id: string } | null,
    error: null as string | null,
    refreshTenant: vi.fn(),
  },
}));

vi.mock('@/contexts/TenantContext', () => ({
  useRole: () => 'gestor',
  useTenant: () => ({
    tenant: estado.tenant,
    tenantId: estado.tenant?.id ?? null,
    trocandoLoja: false,
    error: estado.error,
    refreshTenant: estado.refreshTenant,
  }),
}));
vi.mock('./Sidebar', () => ({ Sidebar: () => null }));
vi.mock('./Navbar', () => ({ Navbar: () => null }));
vi.mock('@/components/maintenance/MaintenanceBanner', () => ({ MaintenanceBanner: () => null }));
vi.mock('@/components/onboarding/TourHost', () => ({ TourHost: () => null }));
vi.mock('@/components/legal/AvisoDosTermos', () => ({ AvisoDosTermos: () => null }));

import { DashboardLayout } from './DashboardLayout';

function abrir() {
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/dashboard" element={<DashboardLayout />}>
          <Route index element={<p>tela do meio</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  estado.tenant = null;
  estado.error = null;
  estado.refreshTenant = vi.fn().mockResolvedValue(undefined);
});

describe('layout do painel: leitura da Conta', () => {
  it('falhou: erro no lugar da tela, sem o texto técnico, e Tentar de novo relê', async () => {
    estado.error = 'Erro ao buscar Conta: canceling statement due to statement timeout';
    abrir();
    expect(screen.getByText('Não foi possível carregar sua Conta.')).toBeInTheDocument();
    expect(screen.queryByText('tela do meio')).toBeNull();
    expect(screen.queryByText(/statement timeout/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(estado.refreshTenant).toHaveBeenCalledOnce();
  });

  it('Conta carregada: a tela aparece', () => {
    estado.tenant = { id: 't' };
    abrir();
    expect(screen.getByText('tela do meio')).toBeInTheDocument();
    expect(screen.queryByTestId('erro-ao-carregar')).toBeNull();
  });

  it('sem Conta e sem erro (Superadmin fora de uma Conta): a tela aparece', () => {
    abrir();
    expect(screen.getByText('tela do meio')).toBeInTheDocument();
  });
});
