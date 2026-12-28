import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

/**
 * Checkup 2026-12, lote D (T02 e C19): com o servidor fora, o Dashboard não
 * pode mostrar 0, "vazio" nem "nada esperando". Cada bloco diz que não
 * carregou e oferece "Tentar de novo".
 */

vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: any) => React.cloneElement(children, { width: 400, height: 300 }),
  };
});

vi.mock('@/contexts/TenantContext', () => ({
  useIsSuperAdmin: () => false,
  useTenant: () => ({
    tenant: { id: 't1', name: 'Loja Exemplo' },
    profile: { id: 'p1', role: 'gestor', tenant_id: 't1' },
    tenantId: 't1',
    loading: false,
    error: null,
    refreshTenant: vi.fn(),
    updateTenantSettings: vi.fn(),
  }),
  useTenantId: () => 't1',
  useRole: () => 'gestor',
  useCapabilities: () => ({}),
  useCan: () => true,
}));

vi.mock('@/hooks/useModules', () => ({
  useModules: () => ({ isModuleVisible: () => true, isLoading: false, visibleModules: [] }),
}));

// Gestor administra a Loja: a seção "Por atendente" aparece.
vi.mock('@/hooks/useConversationRotation', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useCanManageRotation: () => true,
}));

// Tudo falha: leitura de tabela e chamada de função.
vi.mock('@/integrations/supabase/client', () => {
  const falha = { data: null, count: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
  const makeBuilder = () => {
    const builder: any = {};
    for (const m of ['select', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'order', 'limit', 'update']) {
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
      channel: vi.fn(() => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn(() => ({ unsubscribe: vi.fn() })) })),
      removeChannel: vi.fn(),
    },
  };
});

import Index from '@/pages/Index';

describe('Dashboard com o servidor fora', () => {
  it('nenhum bloco mostra 0 ou vazio: todos dizem que não carregaram', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <Index />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // O painel
    expect(await screen.findByText('Não foi possível ver o que precisa de atenção.')).toBeInTheDocument();

    // Os quatro cartões de número
    await waitFor(() => expect(screen.getAllByTestId('cartao-com-erro')).toHaveLength(4));
    for (const cartao of screen.getAllByTestId('cartao-com-erro')) {
      expect(within(cartao).getByText('Não foi possível carregar este número.')).toBeInTheDocument();
      expect(within(cartao).queryByText(/^0%?$/)).toBeNull();
    }

    // Seções e gráficos
    for (const titulo of [
      'Não foi possível carregar os números de atendimento.',
      'Não foi possível carregar os números por atendente.',
      'Não foi possível carregar a atividade de mensagens.',
      'Não foi possível carregar o funil.',
      'Não foi possível carregar as atividades recentes.',
      'Não foi possível carregar os números.',
      'Não foi possível carregar os contatos por fonte.',
      'Não foi possível carregar o resumo das automações.',
    ]) {
      expect(await screen.findByText(titulo)).toBeInTheDocument();
    }

    // E nada que finja estar vazio
    for (const vazio of [
      'Tudo em dia!',
      'Nada esperando agora.',
      'Sem mensagens no período',
      'Funil vazio',
      'Sem atividades recentes',
      'Nenhum número conectado',
      'Sem contatos no período',
      'fluxos ativos',
      'Sem números por pessoa para esta Conta.',
    ]) {
      expect(screen.queryByText(vazio)).toBeNull();
    }
  });
});
