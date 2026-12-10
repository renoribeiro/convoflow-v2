import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { mockInvoke, mockRpc } = vi.hoisted(() => ({ mockInvoke: vi.fn(), mockRpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: mockInvoke }, rpc: mockRpc } }));

import { AgentesIaAddonCard } from './AgentesIaAddonCard';

let meu: Record<string, unknown>;
const renderizar = (status: string | null = 'active', liberado: { liberado?: boolean } = { liberado: true }) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AgentesIaAddonCard status={status} {...liberado} />
    </QueryClientProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  meu = { ativo: false, motivo: 'desligado', ate: null, gasto: 'absorver', preco_centavos: 9700 };
  mockRpc.mockImplementation(async () => ({ data: meu, error: null }));
  mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
});

describe('AgentesIaAddonCard', () => {
  it('a chave de venda nasce desligada: nada aparece e nada é consultado', () => {
    const { container } = renderizar('active', {});
    expect(container).toBeEmptyDOMElement();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('sem preço salvo não aparece', async () => {
    meu.preco_centavos = null;
    renderizar();
    await waitFor(() => expect(mockRpc).toHaveBeenCalled());
    expect(screen.queryByTestId('cartao-agentes-ia')).toBeNull();
  });

  it('contrata depois de confirmar, e avisa do gasto repassado', async () => {
    meu.gasto = 'repassar';
    renderizar();
    fireEvent.click(await screen.findByRole('button', { name: /Contratar por R\$\s97,00\/mês/ }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('proporcional aos dias que faltam');
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Uso do Agente de IA');
    expect(mockInvoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Contratar' }));
    await waitFor(() => expect(mockInvoke).toHaveBeenCalledWith('agentes-ia-complemento', { body: { ligar: true } }));
  });

  it('desliga depois de confirmar', async () => {
    Object.assign(meu, { ativo: true, motivo: 'pago' });
    renderizar();
    fireEvent.click(await screen.findByRole('button', { name: 'Desligar os Agentes de IA' }));
    fireEvent.click(screen.getByRole('button', { name: 'Desligar' }));
    await waitFor(() => expect(mockInvoke).toHaveBeenCalledWith('agentes-ia-complemento', { body: { ligar: false } }));
  });

  it('teste grátis, cartão atrasado e sem assinatura: sem botão', async () => {
    for (const [status, frase] of [['past_due', 'Atualize o cartão'], [null, 'Assine o plano']] as const) {
      const { unmount } = renderizar(status);
      expect(await screen.findByText(new RegExp(frase))).toBeInTheDocument();
      expect(screen.queryByRole('button')).toBeNull();
      unmount();
    }
  });
});
