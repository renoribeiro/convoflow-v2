import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Gráfico "Performance por Tipo de Ação" do Histórico de execuções
 * (20261203000001_passos_das_automacoes).
 *
 * Os registros dos passos (automation_step_logs) chegavam sem a Loja, e a tela
 * busca só os da Loja aberta: o gráfico ficava sempre vazio. Com a Loja
 * preenchida no banco, a busca devolve os passos e o gráfico mostra barras.
 * Aqui o banco é falso: a prova é que, quando a busca filtrada pela Loja traz
 * registros, as barras aparecem; e que sem registros o gráfico fica sem barras.
 */

// ResponsiveContainer fica 0x0 no jsdom e o recharts não desenha nada.
vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('recharts')>();
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      React.cloneElement(children, { width: 600, height: 300 } as Record<string, unknown>),
  };
});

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
    const filtros: unknown[][] = [];
    for (const metodo of ['select', 'eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'in', 'is', 'order', 'limit']) {
      q[metodo] = (...args: unknown[]) => {
        state.chamadas.push({ tabela, metodo, args });
        if (metodo === 'eq') filtros.push(args);
        return q;
      };
    }
    // Como o banco: só devolve as linhas da Loja pedida no filtro tenant_id.
    q.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => {
      const loja = filtros.find(([coluna]) => coluna === 'tenant_id')?.[1];
      const linhas = (state.dados[tabela] ?? []).filter(
        (l) => (l as { tenant_id?: string }).tenant_id === loja,
      );
      return Promise.resolve({ data: linhas, error: null }).then(ok, erro);
    };
    return q;
  };
  return { supabase: { from: (tabela: string) => consulta(tabela) } };
});

const LOJA = 'aaaaaaaa-0000-4000-8000-00000000000a';
const OUTRA_LOJA = 'aaaaaaaa-0000-4000-8000-00000000000b';

vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({ tenant: { id: 'aaaaaaaa-0000-4000-8000-00000000000a' } }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { AutomationAnalytics } from './AutomationAnalytics';

const FLUXO = 'aaaaaaaa-0000-4000-8000-0000000000f1';

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AutomationAnalytics />
    </QueryClientProvider>,
  );
}

const execucao = (id: string, status: string, tenant_id: string) => ({
  id, flow_id: FLUXO, status, tenant_id, current_step: 1,
  started_at: '2030-05-20T12:00:00Z', completed_at: '2030-05-20T12:00:30Z',
  automation_flows: { name: 'Boas vindas', trigger_type: 'message_received' },
});

const passo = (id: string, step_type: string, status: string, tenant_id: string) => ({
  id, execution_id: 'e1', step_type, status, tenant_id,
  started_at: '2030-05-20T12:00:00Z', completed_at: '2030-05-20T12:00:01Z',
  automation_executions: { flow_id: FLUXO, automation_flows: { name: 'Boas vindas' } },
});

/** O cartão do gráfico (o título fica no cabeçalho do mesmo Card). */
function cartaoDoGrafico(): HTMLElement {
  const titulo = screen.getByText('Performance por Tipo de Ação');
  const cartao = titulo.closest('.rounded-lg') as HTMLElement | null;
  if (!cartao) throw new Error('cartão do gráfico não encontrado');
  return cartao;
}

const barras = (el: HTMLElement) => el.querySelectorAll('.recharts-bar-rectangle path');

beforeEach(() => {
  state.chamadas = [];
  state.dados = {
    automation_executions: [execucao('e1', 'completed', LOJA)],
    automation_flows: [{ id: FLUXO, name: 'Boas vindas', active: true, tenant_id: LOJA }],
    automation_step_logs: [],
  };
});

describe('Performance por Tipo de Ação', () => {
  it('mostra barras quando a Loja tem registros de passos', async () => {
    state.dados.automation_step_logs = [
      passo('p1', 'send_message', 'completed', LOJA),
      passo('p2', 'send_message', 'completed', LOJA),
      passo('p3', 'add_tag', 'failed', LOJA),
      // De outra Loja: o filtro da tela não traz.
      passo('p4', 'update_contact', 'completed', OUTRA_LOJA),
    ];
    montar();
    expect(await screen.findByText('Total de Execuções')).toBeInTheDocument();

    await waitFor(() => expect(barras(cartaoDoGrafico()).length).toBeGreaterThan(0));
    const cartao = cartaoDoGrafico();
    // Um rótulo por tipo de ação da Loja, com o nome do catálogo.
    expect(cartao.textContent).toContain('Enviar Mensagem');
    expect(cartao.textContent).toContain('Adicionar etiqueta');
    expect(cartao.textContent).not.toContain('Atualizar Contato');

    // A busca dos passos foi filtrada pela Loja aberta.
    const filtros = state.chamadas
      .filter((c) => c.tabela === 'automation_step_logs' && c.metodo === 'eq')
      .map((c) => c.args);
    expect(filtros).toEqual([['tenant_id', LOJA]]);
  });

  it('sem registros da Loja, o gráfico fica sem barras (como era antes do acerto)', async () => {
    // Os passos existiam, mas sem a Loja: a busca filtrada não trazia nada.
    state.dados.automation_step_logs = [
      { ...passo('p1', 'send_message', 'completed', LOJA), tenant_id: null },
    ];
    montar();
    expect(await screen.findByText('Total de Execuções')).toBeInTheDocument();
    await waitFor(() =>
      expect(state.chamadas.some((c) => c.tabela === 'automation_step_logs' && c.metodo === 'eq')).toBe(true),
    );
    expect(barras(cartaoDoGrafico())).toHaveLength(0);
    expect(cartaoDoGrafico().textContent).not.toContain('Enviar Mensagem');
  });
});
