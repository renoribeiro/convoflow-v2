import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

/**
 * Checkup 2026-12, lote E (T02): com o servidor fora, nenhuma tela mostra
 * "nenhum", lista vazia, 0 nem formulário com Salvar. Cada uma diz o que não
 * carregou e oferece "Tentar de novo".
 */

vi.mock('@/contexts/TenantContext', () => {
  const tenant = { id: 't1', name: 'Loja Exemplo', kind: 'store', settings: {} };
  const ctx = {
    tenant,
    profile: { id: 'p1', user_id: 'u1', role: 'gestor', tenant_id: 't1' },
    tenantId: 't1',
    loading: false,
    error: null,
    refreshTenant: vi.fn(),
    updateTenantSettings: vi.fn(),
  };
  return {
    useTenant: () => ctx,
    useTenantId: () => 't1',
    useRole: () => 'gestor',
    useCapabilities: () => ({}),
    useCan: () => true,
    useIsSuperAdmin: () => false,
    useIsTenantAdmin: () => true,
  };
});

vi.mock('@/contexts/AuthContext', () => ({
  // Item 7 (30/12): os pedidos que exigem login esperam a sessão.
  useTemSessao: () => true,
  useAuth: () => ({ user: { id: 'u1', email: 'pessoa@example.com' }, loading: false, session: {} }),
}));

vi.mock('@/hooks/useModules', () => ({
  useModules: () => ({ isModuleVisible: () => true, isLoading: false, visibleModules: [] }),
}));

// Tudo falha: leitura de tabela, chamada de função e função do servidor.
vi.mock('@/integrations/supabase/client', () => {
  const falha = { data: null, count: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
  const makeBuilder = () => {
    const builder: any = {};
    for (const m of ['select', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'not', 'or', 'order', 'limit', 'range', 'update', 'filter', 'contains', 'match']) {
      builder[m] = vi.fn(() => builder);
    }
    builder.single = vi.fn(() => Promise.resolve(falha));
    builder.maybeSingle = vi.fn(() => Promise.resolve(falha));
    builder.then = (resolve: any, reject: any) => Promise.resolve(falha).then(resolve, reject);
    return builder;
  };
  return {
    supabase: {
      from: vi.fn(() => makeBuilder()),
      rpc: vi.fn(() => Promise.resolve(falha)),
      functions: { invoke: vi.fn(() => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } })) },
      auth: { getUser: vi.fn(() => Promise.resolve({ data: { user: null }, error: null })) },
      channel: vi.fn(() => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn(() => ({ unsubscribe: vi.fn() })) })),
      removeChannel: vi.fn(),
    },
  };
});

import { DeliveryLog } from '@/components/reports/DeliveryLog';
import { QuickRepliesSettings } from '@/components/settings/QuickRepliesSettings';
import { RotationSettings } from '@/components/settings/RotationSettings';
import { ProfileSettings } from '@/components/settings/ProfileSettings';
import { NotificationCenter } from '@/components/notifications/NotificationCenter';
import { WhatsAppStatusCompact } from '@/components/dashboard/WhatsAppStatusCompact';
import { FollowupsList } from '@/components/followups/FollowupsList';
import { CampaignsList } from '@/components/campaigns/CampaignsList';
import { TrafficSourceConfig } from '@/components/tracking/TrafficSourceConfig';
import { AutomationBuilder } from '@/components/automation/AutomationBuilder';
import { AgentesIaAddonCard } from '@/components/settings/AgentesIaAddonCard';

function montar(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

async function esperaErro(titulo: string) {
  expect(await screen.findByText(titulo, {}, { timeout: 3000 })).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /Tentar de novo/ }).length).toBeGreaterThan(0);
}

describe('telas com o servidor fora (lote E)', () => {
  it('Entregas: o histórico diz que não carregou, não "nenhuma execução"', async () => {
    montar(<DeliveryLog />);
    await esperaErro('Não foi possível carregar o histórico de entregas.');
    expect(screen.queryByText('Nenhuma execução encontrada')).toBeNull();
  });

  it('Respostas rápidas: erro no lugar de "nenhuma resposta ainda"', async () => {
    montar(<QuickRepliesSettings />);
    await esperaErro('Não foi possível carregar as respostas rápidas desta Loja.');
    expect(screen.queryByText('Nenhuma resposta rápida ainda')).toBeNull();
  });

  it('Distribuição: sem formulário e sem "Salvar distribuição"', async () => {
    montar(<RotationSettings />);
    expect(await screen.findAllByTestId('erro-ao-carregar', {}, { timeout: 3000 })).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Salvar distribuição/ })).toBeNull();
  });

  it('Perfil: sem formulário vazio e sem "Salvar Alterações"', async () => {
    montar(<ProfileSettings />);
    await esperaErro('Não foi possível carregar seu perfil.');
    expect(screen.queryByRole('button', { name: /Salvar Alterações/ })).toBeNull();
  });

  it('Notificações: o sino diz que não carregou, não "Nenhuma notificação"', async () => {
    montar(<NotificationCenter />);
    fireEvent.click(screen.getByRole('button', { name: /notifica/i }));
    await esperaErro('Não foi possível carregar as notificações.');
    expect(screen.queryByText('Nenhuma notificação')).toBeNull();
  });

  it('Números no Dashboard: erro, não "nenhum número conectado"', async () => {
    montar(<WhatsAppStatusCompact />);
    await esperaErro('Não foi possível carregar os números.');
    expect(screen.queryByText('Nenhum número conectado')).toBeNull();
  });

  it('Follow ups: a lista diz que não carregou', async () => {
    montar(<FollowupsList status="pending" />);
    expect(await screen.findAllByTestId('erro-ao-carregar', {}, { timeout: 3000 })).not.toHaveLength(0);
    expect(screen.queryByText(/Nenhum follow up/i)).toBeNull();
  });

  it('Campanhas: a lista diz que não carregou', async () => {
    montar(<CampaignsList status="active" onEdit={vi.fn()} />);
    expect(await screen.findAllByTestId('erro-ao-carregar', {}, { timeout: 3000 })).not.toHaveLength(0);
    expect(screen.queryByText(/Nenhuma campanha/i)).toBeNull();
  });

  it('Fontes: a lista diz que não carregou', async () => {
    montar(<TrafficSourceConfig />);
    expect(await screen.findAllByTestId('erro-ao-carregar', {}, { timeout: 3000 })).not.toHaveLength(0);
    expect(screen.queryByText(/Nenhuma fonte/i)).toBeNull();
  });

  it('Assinatura: o cartão de Agentes de IA não some quando a leitura falha', async () => {
    montar(<AgentesIaAddonCard status="active" liberado />);
    await esperaErro('Não foi possível carregar o complemento Agentes de IA.');
  });

  it('Automação aberta para editar: sem construtor vazio e sem "Salvar"', async () => {
    montar(<AutomationBuilder flowId="aaaaaaaa-0000-4000-8000-000000000001" onClose={vi.fn()} />);
    await esperaErro('Não foi possível carregar esta automação.');
    expect(screen.queryByRole('button', { name: /^Salvar/ })).toBeNull();
  });
});
