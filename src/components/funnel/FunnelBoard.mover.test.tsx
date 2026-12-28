import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * "Mover para etapa" no menu do cartão (celular, teclado e leitor de tela):
 * lista as etapas na ordem do funil, marca a atual e grava pelo MESMO
 * caminho do arrastar (a mesma mutação, o mesmo filtro).
 */

const { estado } = vi.hoisted(() => ({
  estado: { tabelas: {} as Record<string, unknown[]>, mutate: null as unknown as ReturnType<typeof vi.fn> },
}));

vi.mock('@/hooks/useSupabaseQuery', () => ({
  useSupabaseQuery: ({ table }: { table: string }) => ({
    data: estado.tabelas[table] ?? [],
    isError: false,
    error: null,
    isLoading: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/useSupabaseMutation', () => ({
  useSupabaseMutation: () => ({ mutate: estado.mutate, isPending: false }),
}));
vi.mock('@/hooks/useLojaStats', () => ({ useLojaContactLastMessage: () => ({ data: [] }) }));
vi.mock('@/hooks/useContactLinks', () => ({ useContactLinkIndex: () => ({ hiddenInstagramIds: new Set<string>() }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/contexts/TenantContext', () => ({
  useRole: () => 'atendente',
  useTenant: () => ({ tenant: { id: 't', kind: 'store' }, tenantId: 't' }),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: vi.fn() } }));
vi.mock('./NewLeadModal', () => ({ NewLeadModal: () => null }));
vi.mock('./EditStageModal', () => ({ EditStageModal: () => null }));
vi.mock('./StageConfigModal', () => ({ StageConfigModal: () => null }));
vi.mock('@/components/contacts/ContactModal', () => ({ ContactModal: () => null }));
vi.mock('@/components/followups/FollowupModal', () => ({ FollowupModal: () => null }));

import { FunnelBoard } from './FunnelBoard';

const E1 = 'aaaaaaaa-0000-4000-8000-0000000000e1';
const E2 = 'aaaaaaaa-0000-4000-8000-0000000000e2';
const E3 = 'aaaaaaaa-0000-4000-8000-0000000000e3';
const ANA = 'aaaaaaaa-0000-4000-8000-000000000101';

function montar() {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <FunnelBoard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  estado.mutate = vi.fn();
  estado.tabelas = {
    // Fora de ordem de propósito: o quadro ordena pela consulta (order).
    funnel_stages: [
      { id: E1, name: 'Novo contato', color: 'blue', order: 1 },
      { id: E2, name: 'Proposta', color: 'amber', order: 2 },
      { id: E3, name: 'Fechado', color: 'green', order: 3 },
    ],
    contacts: [{ id: ANA, name: 'Ana Teste', email: null, phone: '5511999990000', channel: 'whatsapp', username: null, lead_source_id: null, current_stage_id: E2, created_at: '2026-12-01' }],
    lead_sources: [],
  };
});

async function abrirMenuDaAna() {
  montar();
  await userEvent.click(screen.getByRole('button', { name: 'Ações de Ana Teste' }));
  return screen.getByRole('group', { name: 'Mover para etapa' });
}

describe('Mover para etapa', () => {
  it('lista as etapas na ordem do funil e marca a atual', async () => {
    const grupo = await abrirMenuDaAna();
    const itens = within(grupo).getAllByRole('menuitemradio');
    expect(itens.map((i) => i.textContent)).toEqual(['Novo contato', 'Proposta(etapa atual)', 'Fechado']);
    expect(itens[1]).toHaveAttribute('aria-checked', 'true');
    expect(itens[0]).toHaveAttribute('aria-checked', 'false');
  });

  it('escolher outra etapa grava como o arrastar: mesma mutação, mesmo filtro', async () => {
    await abrirMenuDaAna();
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Fechado' }));
    expect(estado.mutate).toHaveBeenCalledOnce();
    expect(estado.mutate).toHaveBeenCalledWith({
      data: { current_stage_id: E3 },
      options: { filter: { column: 'id', operator: 'eq', value: ANA } },
    });
  });

  it('escolher a etapa atual não grava nada', async () => {
    await abrirMenuDaAna();
    await userEvent.click(screen.getByRole('menuitemradio', { name: /Proposta/ }));
    expect(estado.mutate).not.toHaveBeenCalled();
  });

  it('o Atendente também move (só não mexe nas etapas)', async () => {
    await abrirMenuDaAna();
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(3);
  });

  it('o cartão diz ao leitor de tela quem é e em que etapa está, em português', () => {
    montar();
    const cartao = screen.getByRole('button', { name: 'Ana Teste, na etapa Proposta' });
    expect(cartao).toHaveAttribute('aria-roledescription', 'cartão do funil');
  });

  it('coluna vazia não diz mais só "Arraste": diz o caminho que vale no celular também', () => {
    montar();
    expect(screen.queryByText('Arraste os cartões para esta etapa')).toBeNull();
    expect(screen.getAllByText(/Mover para etapa/).length).toBeGreaterThan(0);
  });
});
