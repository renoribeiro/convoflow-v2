import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * "Histórico de execuções" de uma automação (defeito C, 2026-12-03).
 *
 * A tela passava o filtro do fluxo como um objeto, mas useSupabaseQuery
 * espera uma lista (`[...filter]`): com um fluxo escolhido a tela quebrava
 * antes de buscar qualquer coisa. E o Histórico só abre com um fluxo.
 */

type Chamada = { tabela: string; metodo: string; args: unknown[] };

const { state } = vi.hoisted(() => ({
  state: {
    chamadas: [] as Chamada[],
    dados: {} as Record<string, unknown[]>,
  },
}));

vi.mock('@/integrations/supabase/client', () => {
  const consulta = (tabela: string) => {
    const q: Record<string, unknown> = {};
    for (const metodo of ['select', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'order', 'limit']) {
      q[metodo] = (...args: unknown[]) => {
        state.chamadas.push({ tabela, metodo, args });
        return q;
      };
    }
    q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) =>
      Promise.resolve({ data: state.dados[tabela] ?? [], error: null }).then(ok, erro);
    return q;
  };
  return { supabase: { from: (tabela: string) => consulta(tabela) } };
});
vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({ tenant: { id: 'aaaaaaaa-0000-4000-8000-00000000000a' } }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { AutomationAnalytics } from './AutomationAnalytics';

const FLUXO = 'aaaaaaaa-0000-4000-8000-0000000000f1';

function montar(flowId?: string) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AutomationAnalytics flowId={flowId} />
    </QueryClientProvider>,
  );
}

const filtrosDe = (tabela: string) =>
  state.chamadas.filter((c) => c.tabela === tabela && c.metodo === 'eq').map((c) => c.args);

beforeEach(() => {
  state.chamadas = [];
  state.dados = {
    automation_executions: [
      { id: 'e1', flow_id: FLUXO, status: 'completed', started_at: '2030-05-20T12:00:00Z', completed_at: '2030-05-20T12:00:30Z', current_step: 2, automation_flows: { name: 'Boas vindas', trigger_type: 'message_received' } },
      { id: 'e2', flow_id: FLUXO, status: 'failed', started_at: '2030-05-20T13:00:00Z', completed_at: null, current_step: 1, automation_flows: { name: 'Boas vindas', trigger_type: 'message_received' } },
    ],
    automation_step_logs: [],
    automation_flows: [{ id: FLUXO, name: 'Boas vindas', active: true }],
  };
});

describe('Histórico de execuções com um fluxo escolhido', () => {
  it('abre sem quebrar e busca só as execuções daquele fluxo', async () => {
    montar(FLUXO);
    expect(await screen.findByText('Total de Execuções')).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('Boas vindas').length).toBeGreaterThan(0));

    const tenant = ['tenant_id', 'aaaaaaaa-0000-4000-8000-00000000000a'];
    expect(filtrosDe('automation_executions')).toEqual([tenant, ['flow_id', FLUXO]]);
    expect(filtrosDe('automation_step_logs')).toEqual([tenant, ['automation_executions.flow_id', FLUXO]]);
    expect(filtrosDe('automation_flows')).toEqual([tenant]);
  });

  it('mostra os números das execuções do fluxo', async () => {
    montar(FLUXO);
    // Uma concluída e uma com falha: taxa de sucesso e taxa de falha em 50%.
    expect(await screen.findAllByText('50.0%', { selector: 'div' })).toHaveLength(2);
    expect(screen.getByText('Concluída')).toBeInTheDocument();
    expect(screen.getByText('Falhou')).toBeInTheDocument();
  });
});

describe('Histórico sem fluxo: segue igual', () => {
  it('não filtra por fluxo e oferece a escolha de automação', async () => {
    montar();
    expect(await screen.findByText('Total de Execuções')).toBeInTheDocument();
    await waitFor(() => expect(filtrosDe('automation_flows')).toHaveLength(1));
    expect(screen.getByText('Todas as automações')).toBeInTheDocument();
    const tenant = ['tenant_id', 'aaaaaaaa-0000-4000-8000-00000000000a'];
    expect(filtrosDe('automation_executions')).toEqual([tenant]);
    expect(filtrosDe('automation_step_logs')).toEqual([tenant]);
  });
});
