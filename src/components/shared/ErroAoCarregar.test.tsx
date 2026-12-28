import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ErroAoCarregar } from './ErroAoCarregar';
import { estadoDaLista } from '@/lib/query/estadoDaLista';

describe('ErroAoCarregar', () => {
  it('diz o que não carregou, que os dados continuam salvos, e oferece Tentar de novo', async () => {
    const tentar = vi.fn();
    render(<ErroAoCarregar oQue="os chatbots" onTentarDeNovo={tentar} />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Não foi possível carregar os chatbots.')).toBeInTheDocument();
    expect(
      screen.getByText('Seus dados continuam salvos. Foi só a leitura que falhou agora. Tente de novo em alguns segundos.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(tentar).toHaveBeenCalledOnce();
  });

  it('enquanto lê de novo: "Tentando..." e sem segundo clique', () => {
    render(<ErroAoCarregar oQue="o funil" onTentarDeNovo={vi.fn()} tentando />);
    expect(screen.getByRole('button', { name: 'Tentando...' })).toBeDisabled();
  });

  it('mostra o motivo só quando ajuda: sem permissão, sem internet, frase nossa', () => {
    const { rerender } = render(
      <ErroAoCarregar oQue="x" onTentarDeNovo={vi.fn()} erro={{ code: '42501', message: 'permission denied for table webhooks' }} />,
    );
    expect(screen.getByText('Você não tem permissão para isso. Peça ao Gestor da Loja.')).toBeInTheDocument();
    expect(screen.queryByText(/permission denied/)).toBeNull();

    rerender(<ErroAoCarregar oQue="x" onTentarDeNovo={vi.fn()} erro={{ message: 'Failed to fetch' }} />);
    expect(screen.getByText(/Confira a internet/)).toBeInTheDocument();

    rerender(<ErroAoCarregar oQue="x" onTentarDeNovo={vi.fn()} erro={{ code: '57014', message: 'canceling statement due to statement timeout' }} />);
    expect(screen.queryByText(/statement/)).toBeNull();
    expect(screen.queryByText(/fale com o suporte/)).toBeNull();
  });
});

describe('estadoDaLista: carregando, erro, vazio, lista', () => {
  it('primeira leitura em andamento', () => {
    expect(estadoDaLista({ data: undefined, isError: false, isLoading: true })).toBe('carregando');
  });
  it('falhou sem leitura boa: erro, nunca vazio', () => {
    expect(estadoDaLista({ data: undefined, isError: true, isLoading: false })).toBe('erro');
  });
  it('releitura falhou com dados na tela: os dados ficam', () => {
    expect(estadoDaLista({ data: [1, 2], isError: true })).toBe('pronto');
    expect(estadoDaLista({ data: [], isError: true })).toBe('vazio');
  });
  it('leitura boa', () => {
    expect(estadoDaLista({ data: [], isError: false })).toBe('vazio');
    expect(estadoDaLista({ data: [1], isError: false })).toBe('pronto');
  });
  it('consulta desligada (sem Loja aberta) conta como vazia', () => {
    expect(estadoDaLista({ data: undefined, isError: false, isLoading: false })).toBe('vazio');
  });
  it('regra própria de vazio (formulário nunca é vazio)', () => {
    expect(estadoDaLista({ data: [], isError: false }, () => false)).toBe('pronto');
  });
});
