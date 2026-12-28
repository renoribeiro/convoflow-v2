import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

/**
 * Chatbots quando a leitura falha (checkup 2026-12, lote B): antes os cartões
 * diziam 0 e a lista "Nenhum chatbot configurado".
 */

const { estado } = vi.hoisted(() => ({
  estado: { data: undefined as unknown[] | undefined, isError: false, refetch: vi.fn() },
}));

vi.mock('@/hooks/useChatbotFlow', () => ({
  useChatbotList: () => ({
    data: estado.data,
    isError: estado.isError,
    error: estado.isError ? { message: 'Failed to fetch' } : null,
    isLoading: false,
    isFetching: false,
    refetch: estado.refetch,
  }),
  useDeleteChatbot: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useToggleChatbotActive: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/components/shared/FeatureHelp', () => ({ FeatureHelp: () => null }));
vi.mock('@/components/chatbots/NewChatbotFlowModal', () => ({ default: () => null }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import Chatbots from './Chatbots';

const CHATBOT = {
  id: 'aaaaaaaa-0000-4000-8000-000000000010',
  name: 'Boas vindas',
  description: null,
  is_active: true,
  is_published: true,
  triggers: [],
  node_count: 3,
  created_at: '2026-12-01T12:00:00Z',
  updated_at: '2026-12-01T12:00:00Z',
};

function abrir() {
  render(
    <MemoryRouter>
      <Chatbots />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  estado.data = undefined;
  estado.isError = false;
  estado.refetch = vi.fn();
});

describe('Chatbots: leitura', () => {
  it('falhou: erro com Tentar de novo, sem "Nenhum chatbot" e sem cartões em 0', async () => {
    estado.isError = true;
    abrir();
    expect(screen.getByText('Não foi possível carregar os chatbots.')).toBeInTheDocument();
    expect(screen.getByText(/Confira a internet/)).toBeInTheDocument();
    expect(screen.queryByText('Nenhum chatbot configurado')).toBeNull();
    expect(screen.queryByText('Ativos')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(estado.refetch).toHaveBeenCalledOnce();
  });

  it('releitura falhou com a lista na tela: a lista fica', () => {
    estado.data = [CHATBOT];
    estado.isError = true;
    abrir();
    expect(screen.getByText('Boas vindas')).toBeInTheDocument();
    expect(screen.queryByTestId('erro-ao-carregar')).toBeNull();
  });

  it('leitura boa e vazia: o vazio de sempre', () => {
    estado.data = [];
    abrir();
    expect(screen.getByText('Nenhum chatbot configurado')).toBeInTheDocument();
    expect(screen.queryByTestId('erro-ao-carregar')).toBeNull();
  });
});
