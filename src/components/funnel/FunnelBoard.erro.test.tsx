import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Funil e "Configurar etapas do funil" quando a leitura falha (checkup
 * 2026-12, lote B). Antes: leitura das etapas falhou = "funil vazio" com o
 * botão de criar etapas; leitura dos contatos falhou = colunas sem lead.
 */

type Leitura = { data?: unknown[]; isError?: boolean; isLoading?: boolean };
const { estado } = vi.hoisted(() => ({
  estado: {
    tabelas: {} as Record<string, Leitura>,
    refetch: {} as Record<string, ReturnType<typeof vi.fn>>,
  },
}));

vi.mock('@/hooks/useSupabaseQuery', () => ({
  useSupabaseQuery: ({ table }: { table: string }) => {
    const l = estado.tabelas[table] ?? { data: [] };
    estado.refetch[table] ??= vi.fn();
    return {
      data: l.data,
      isError: !!l.isError,
      error: l.isError ? { code: '57014', message: 'canceling statement due to statement timeout' } : null,
      isLoading: !!l.isLoading,
      isFetching: false,
      refetch: estado.refetch[table],
    };
  },
}));
vi.mock('@/hooks/useSupabaseMutation', () => ({ useSupabaseMutation: () => ({ mutate: vi.fn(), isPending: false }) }));
vi.mock('@/hooks/useLojaStats', () => ({ useLojaContactLastMessage: () => ({ data: [] }) }));
vi.mock('@/hooks/useContactLinks', () => ({ useContactLinkIndex: () => ({ hiddenInstagramIds: new Set<string>() }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/contexts/TenantContext', () => ({
  useRole: () => 'gestor',
  useTenant: () => ({ tenant: { id: 't', kind: 'store' }, tenantId: 't' }),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));
vi.mock('./NewLeadModal', () => ({ NewLeadModal: () => null }));
vi.mock('./EditStageModal', () => ({ EditStageModal: () => null }));

import { FunnelBoard } from './FunnelBoard';
import { StageConfigModal } from './StageConfigModal';

const ETAPA = { id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'Proposta', color: 'blue', order: 1 };

function montar(ui: React.ReactElement) {
  const qc = new QueryClient();
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  estado.tabelas = { funnel_stages: { data: [ETAPA] }, contacts: { data: [] }, lead_sources: { data: [] } };
  estado.refetch = {};
});

describe('quadro do funil', () => {
  it('etapas não carregaram: erro com Tentar de novo, nunca "funil vazio" nem criar etapas', async () => {
    estado.tabelas.funnel_stages = { isError: true };
    montar(<FunnelBoard />);
    expect(screen.getByText('Não foi possível carregar o funil.')).toBeInTheDocument();
    expect(screen.queryByTestId('funil-vazio')).toBeNull();
    expect(screen.queryByRole('button', { name: /Configurar etapas/ })).toBeNull();
    expect(screen.queryByText(/statement timeout/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(estado.refetch.funnel_stages).toHaveBeenCalledOnce();
    expect(estado.refetch.contacts).not.toHaveBeenCalled();
  });

  it('contatos não carregaram: erro, e não colunas vazias', () => {
    estado.tabelas.contacts = { isError: true };
    montar(<FunnelBoard />);
    expect(screen.getByText('Não foi possível carregar o funil.')).toBeInTheDocument();
    expect(screen.queryByText('Proposta')).toBeNull();
  });

  it('releitura falhou com o funil na tela: as colunas ficam', () => {
    estado.tabelas.funnel_stages = { data: [ETAPA], isError: true };
    montar(<FunnelBoard />);
    expect(screen.getByText('Proposta')).toBeInTheDocument();
    expect(screen.queryByTestId('erro-ao-carregar')).toBeNull();
  });
});

describe('janela Configurar etapas do funil', () => {
  it('leitura falhou: erro no lugar da lista e sem "Adicionar etapa"', () => {
    estado.tabelas.funnel_stages = { isError: true };
    montar(<StageConfigModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText('Não foi possível carregar as etapas do funil.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Adicionar etapa/ })).toBeNull();
    expect(screen.queryByLabelText('Nome da etapa')).toBeNull();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });

  it('leitura boa: lista e formulário de adicionar', () => {
    montar(<StageConfigModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText('Proposta')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Adicionar etapa/ })).toBeInTheDocument();
    expect(screen.queryByTestId('erro-ao-carregar')).toBeNull();
  });
});
