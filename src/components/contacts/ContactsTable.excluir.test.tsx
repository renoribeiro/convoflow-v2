import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * Quem exclui contato (checkup 2026-12, lote F; migração 20270102000001):
 * Gestor, Gerente e Superadmin. O Atendente não vê "Excluir". A frase de
 * "nada saiu" diz quem pode excluir, e a do contato com mensagens continua a
 * do A3 (o banco recusa para todos).
 */

const { state } = vi.hoisted(() => ({
  state: {
    capacidades: {} as Record<string, boolean>,
    opcoes: [] as Array<Record<string, unknown>>,
  },
}));

vi.mock('@/hooks/useSupabaseQuery', () => ({
  useSupabaseQuery: () => ({
    data: [
      {
        id: 'aaaaaaaa-0000-4000-8000-000000000101',
        channel: 'whatsapp',
        name: 'Contato Exemplo',
        phone: '5585999990201',
        username: null,
        created_at: '2026-09-01T00:00:00Z',
        updated_at: '2026-09-01T00:00:00Z',
        conversations: [],
        contact_tags: [],
      },
    ],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    isFetching: false,
  }),
}));
vi.mock('@/hooks/useSupabaseMutation', () => ({
  useSupabaseMutation: (opcoes: Record<string, unknown>) => {
    state.opcoes.push(opcoes);
    return { mutateAsync: vi.fn(), isPending: false };
  },
}));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock('@/hooks/useContactLinks', async () => {
  const { buildLinkIndex } = await import('@/lib/contacts/links');
  return {
    useContactLinkIndex: () => buildLinkIndex([] as never),
    useUnlinkContact: () => ({ mutate: vi.fn(), isPending: false }),
  };
});
vi.mock('@/contexts/TenantContext', () => ({
  useCan: (capacidade: string) => state.capacidades[capacidade] === true,
}));
vi.mock('@/components/contacts/LinkContactDialog', () => ({ LinkContactDialog: () => null }));

import { ContactsTable } from './ContactsTable';

const semFiltros = { search: '', stage: '', source: '', tags: [] as string[] };

function abrirMenu() {
  render(
    <MemoryRouter>
      <ContactsTable filters={semFiltros} onEdit={vi.fn()} />
    </MemoryRouter>,
  );
  const [gatilho] = screen.getAllByRole('button', { name: 'Ações de Contato Exemplo' });
  fireEvent.keyDown(gatilho as HTMLElement, { key: 'Enter' });
}

beforeEach(() => {
  state.capacidades = { 'contacts.manage': true };
  state.opcoes = [];
});

describe('ContactsTable — quem exclui contato', () => {
  it('Atendente (sem contacts.delete) não vê "Excluir"', () => {
    state.capacidades = { 'contacts.manage': true, 'contacts.delete': false };
    abrirMenu();
    expect(screen.getByText('Editar')).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Excluir/ })).toBeNull();
  });

  it('Gestor, Gerente e Superadmin (com contacts.delete) veem "Excluir"', () => {
    state.capacidades = { 'contacts.manage': true, 'contacts.delete': true };
    abrirMenu();
    expect(screen.getByRole('menuitem', { name: /Excluir/ })).toBeInTheDocument();
  });

  it('nada saiu: a frase diz quem pode excluir', () => {
    state.capacidades = { 'contacts.manage': true, 'contacts.delete': true };
    abrirMenu();
    const apagar = state.opcoes.find((o) => o.operation === 'delete' && o.table === 'contacts');
    expect(apagar?.semLinhaMessage).toBe(
      'Você não tem permissão para excluir este contato. Quem exclui é o Gestor da Loja ou o Gerente da Conta.',
    );
    // A frase do contato com mensagens (A3) continua a mesma.
    expect((apagar?.mensagemPorCodigo as Record<string, string>)['23503']).toContain('já tem mensagens');
  });
});
