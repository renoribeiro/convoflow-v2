import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Sino de notificações (checkup 2026-12, item 8, T09): Esc fecha, o foco
 * entra no painel e volta ao sino, e cada aviso é um botão. Dados inventados.
 */

const { estado } = vi.hoisted(() => ({
  estado: {
    avisos: [] as Array<Record<string, unknown>>,
    updates: [] as unknown[],
  },
}));

vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'aaaaaaaa-0000-4000-8000-0000000000f1' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/integrations/supabase/client', () => {
  const select = () => ({
    order: () => ({ limit: async () => ({ data: estado.avisos, error: null }) }),
  });
  const update = (valor: unknown) => {
    estado.updates.push(valor);
    return { eq: async () => ({ error: null }) };
  };
  return { supabase: { from: () => ({ select, update }) } };
});

import { NotificationCenter } from './NotificationCenter';

function Rota() {
  const { pathname } = useLocation();
  return <p data-testid="rota">{pathname}</p>;
}

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/dashboard']}>
        <NotificationCenter />
        <Rota />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  estado.updates = [];
  estado.avisos = [
    { id: 'n1', title: 'Número desconectado', message: 'Reconecte o número da Loja.', type: 'warning', is_read: false, created_at: new Date().toISOString(), action_url: '/dashboard/whatsapp-numbers', action_label: 'Ver números' },
    { id: 'n2', title: 'Campanha enviada', message: 'Tudo certo.', type: 'success', is_read: true, created_at: new Date().toISOString(), action_url: null, action_label: null },
  ];
});

describe('sino de notificações', () => {
  it('o sino diz quantas não lidas há', async () => {
    montar();
    expect(await screen.findByRole('button', { name: 'Notificações, 1 não lida' }, { timeout: 5000 })).toBeInTheDocument();
  });

  it('Esc fecha o painel e o foco volta ao sino', async () => {
    montar();
    const sino = await screen.findByRole('button', { name: /^Notificações/ });
    await userEvent.click(sino);
    const painel = await screen.findByRole('dialog', { name: 'Notificações' });
    expect(painel).toBeInTheDocument();
    // O foco entrou no painel.
    await waitFor(() => expect(painel.contains(document.activeElement)).toBe(true));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notificações' })).toBeNull());
    expect(sino).toHaveFocus();
  });

  it('cada aviso é um botão: Enter marca como lido e abre o link', async () => {
    montar();
    await userEvent.click(await screen.findByRole('button', { name: /^Notificações/ }));
    const aviso = await screen.findByRole('button', { name: /Não lida:\s*Número desconectado/ }, { timeout: 5000 });
    aviso.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByTestId('rota')).toHaveTextContent('/dashboard/whatsapp-numbers'));
    expect(estado.updates).toContainEqual({ is_read: true });
    expect(estado.updates).toHaveLength(1);
  });

  it('não há botão dentro de botão (o "Ver números" é texto do próprio aviso)', async () => {
    montar();
    await userEvent.click(await screen.findByRole('button', { name: /^Notificações/ }));
    await screen.findByRole('button', { name: /Número desconectado/ }, { timeout: 5000 });
    const painel = screen.getByRole('dialog', { name: 'Notificações' });
    expect(painel.querySelector('button button')).toBeNull();
  });
});
