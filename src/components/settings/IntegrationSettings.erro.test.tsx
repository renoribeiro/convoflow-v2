import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

/**
 * Avisos para sistemas quando a leitura falha (checkup 2026-12, lote B).
 * Antes: Lojas não carregaram = "A Conta ainda não tem Loja."; avisos não
 * carregaram = "Nenhum aviso cadastrado ainda.", com o formulário aberto para
 * cadastrar de novo o que já existia.
 */

const { estado } = vi.hoisted(() => ({
  estado: {
    lojasFalharam: false,
    avisos: undefined as unknown[] | undefined,
    avisosErro: false,
    refetchAvisos: vi.fn(),
    recarregarLojas: vi.fn(),
  },
}));

vi.mock('@/hooks/useAvisos', () => ({
  useLojasDosAvisos: () => ({
    lojas: estado.lojasFalharam ? [] : [{ id: 'loja-centro', name: 'Loja Centro' }],
    escolhe: true,
    lojaAberta: null,
    carregando: false,
    falhou: estado.lojasFalharam,
    erro: estado.lojasFalharam ? { message: 'Failed to fetch' } : null,
    relendo: false,
    recarregar: estado.recarregarLojas,
  }),
  useAvisos: () => ({
    data: estado.avisos,
    isError: estado.avisosErro,
    error: estado.avisosErro ? { code: '57014', message: 'canceling statement due to statement timeout' } : null,
    isLoading: false,
    isFetching: false,
    refetch: estado.refetchAvisos,
  }),
  useEntregasDoAviso: () => ({ data: [], isLoading: false, isError: false }),
  useMexerNosAvisos: () => ({
    criar: { mutateAsync: vi.fn(), isPending: false },
    salvar: { mutateAsync: vi.fn(), isPending: false },
    remover: { mutateAsync: vi.fn(), isPending: false },
    testar: { mutateAsync: vi.fn(), isPending: false },
    reenviar: { mutateAsync: vi.fn(), isPending: false },
  }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { IntegrationSettings } from './IntegrationSettings';

const AVISO = {
  id: 'aaaaaaaa-0000-4000-8000-000000000030',
  tenant_id: 'loja-centro',
  name: 'Planilha de leads',
  url: 'https://hook.exemplo.com/abc',
  events: ['lead.novo'],
  is_active: true,
  secret: null,
  created_at: '2026-12-01T12:00:00Z',
};

function abrir() {
  render(
    <MemoryRouter>
      <IntegrationSettings />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  estado.lojasFalharam = false;
  estado.avisos = [];
  estado.avisosErro = false;
  estado.refetchAvisos = vi.fn();
  estado.recarregarLojas = vi.fn();
});

describe('Avisos para sistemas: leitura', () => {
  it('avisos não carregaram: erro, sem "Nenhum aviso" e sem formulário de criar', async () => {
    estado.avisos = undefined;
    estado.avisosErro = true;
    abrir();
    expect(screen.getByText('Não foi possível carregar os avisos cadastrados.')).toBeInTheDocument();
    expect(screen.queryByText('Nenhum aviso cadastrado ainda.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Criar aviso' })).toBeNull();
    expect(screen.queryByText(/statement timeout/)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(estado.refetchAvisos).toHaveBeenCalledOnce();
  });

  it('Lojas não carregaram: erro, e não "A Conta ainda não tem Loja"', async () => {
    estado.lojasFalharam = true;
    abrir();
    expect(screen.getByText('Não foi possível carregar as Lojas da Conta.')).toBeInTheDocument();
    expect(screen.queryByText('A Conta ainda não tem Loja.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Criar aviso' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(estado.recarregarLojas).toHaveBeenCalledOnce();
  });

  it('releitura falhou com avisos na tela: a lista e o formulário ficam', () => {
    estado.avisos = [AVISO];
    estado.avisosErro = true;
    abrir();
    expect(screen.getByText('Planilha de leads')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar aviso' })).toBeInTheDocument();
    expect(screen.queryByTestId('erro-ao-carregar')).toBeNull();
  });
});
