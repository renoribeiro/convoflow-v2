/**
 * /confirmar-email (F7): o link da troca do email do Gerente só vale com o
 * clique em Confirmar, o código sai do endereço na hora, e cada resposta do
 * servidor vira a frase certa. Valores inventados; nada toca a rede.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke } } }));
vi.mock('@/components/marca/Logo', () => ({ Logo: () => <span>logo</span> }));

import ConfirmarEmail from './ConfirmarEmail';

const CODIGO = 'A'.repeat(43);
function abrir(busca: string) {
  window.history.replaceState(null, '', `/confirmar-email${busca}`);
  return render(<MemoryRouter><ConfirmarEmail /></MemoryRouter>);
}

describe('ConfirmarEmail', () => {
  beforeEach(() => invoke.mockReset());

  it('só confirma com o clique; o código sai do endereço na hora', async () => {
    invoke.mockResolvedValue({ data: { ok: true, situacao: 'falta_outro' }, error: null });
    abrir(`?codigo=${CODIGO}`);
    expect(window.location.search).toBe('');
    expect(invoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(screen.getByText('Confirmação registrada.')).toBeInTheDocument());
    expect(invoke).toHaveBeenCalledWith('revenda-painel', { body: { acao: 'confirmar_email', codigo: CODIGO } });
    expect(screen.getByText(/A troca vale quando o outro email também confirmar/)).toBeInTheDocument();
  });

  it('segunda confirmação: email trocado', async () => {
    invoke.mockResolvedValue({ data: { ok: true, situacao: 'trocado' }, error: null });
    abrir(`?codigo=${CODIGO}`);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Email trocado' })).toBeInTheDocument());
  });

  it('link vencido: a frase do servidor', async () => {
    const resposta = new Response(JSON.stringify({ error: { message: 'Este link não vale mais. Peça uma nova troca a quem cuida da sua Conta.' } }), { status: 400 });
    invoke.mockResolvedValue({ data: null, error: { message: 'Edge Function returned a non-2xx status code', context: resposta } });
    abrir(`?codigo=${CODIGO}`);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(screen.getByText(/Este link não vale mais/)).toBeInTheDocument());
  });

  it('sem código ou código estranho: nem oferece o botão', () => {
    abrir('?codigo=curto');
    expect(screen.queryByRole('button', { name: 'Confirmar' })).toBeNull();
    expect(screen.getByText(/Este link não vale mais/)).toBeInTheDocument();
  });
});
