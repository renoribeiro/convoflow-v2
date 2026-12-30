/**
 * C21 do checkup 2026-12 (lote F): a aba Monitoramento lia `webhook_logs`,
 * parada desde maio de 2026, e mostrava "Nenhum número mandou aviso" para
 * número que recebia mensagem todo dia. Agora ela lê a última mensagem
 * recebida de cada número, da função `numeros_mensagens_recebidas`
 * (migração 20270102000002), e nunca a tabela parada.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';

const rpc = vi.fn();
const from = vi.fn();
vi.mock('@/hooks/useSupabase', () => ({
  useSupabase: () => ({ supabase: { rpc, from } }),
}));

import { WebhookDashboard } from './WebhookDashboard';

const N1 = 'aaaaaaaa-0000-4000-8000-000000000001';
const N2 = 'aaaaaaaa-0000-4000-8000-000000000002';

describe('WebhookDashboard: mensagens recebidas por número', () => {
  beforeEach(() => {
    rpc.mockReset();
    from.mockReset();
  });

  it('mostra, por número, a última mensagem recebida (horário de Brasília) e quantas chegaram em 24 horas', async () => {
    rpc.mockResolvedValue({
      data: [
        // 15h05 UTC = 12h05 em Brasília.
        { whatsapp_instance_id: N1, ultima_recebida_em: '2026-12-20T15:05:00Z', recebidas_24h: 7 },
        { whatsapp_instance_id: N2, ultima_recebida_em: null, recebidas_24h: 0 },
      ],
      error: null,
    });

    render(<WebhookDashboard numeros={[{ id: N1, name: 'Loja Centro' }, { id: N2, name: 'Loja Praia' }]} />);

    expect(await screen.findByText('Mensagens recebidas por número')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/20\/12 12:05/)).toBeInTheDocument());
    expect(screen.getByText('Loja Centro')).toBeInTheDocument();
    expect(screen.getByText('Loja Praia')).toBeInTheDocument();
    expect(screen.getByTestId(`recebidas-24h-${N1}`)).toHaveTextContent('7');
    expect(screen.getByText('Nenhuma mensagem recebida ainda neste número.')).toBeInTheDocument();

    expect(rpc).toHaveBeenCalledWith('numeros_mensagens_recebidas', { p_instancias: [N1, N2] });
    // A tabela parada nunca mais é lida.
    expect(from).not.toHaveBeenCalled();
    expect(screen.queryByText(/Avisos dos números/)).not.toBeInTheDocument();
  });

  it('leitura que falhou diz isso, com "Tentar de novo", e nunca mostra 0', async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'falhou' } });
    rpc.mockResolvedValueOnce({
      data: [{ whatsapp_instance_id: N1, ultima_recebida_em: '2026-12-20T15:05:00Z', recebidas_24h: 3 }],
      error: null,
    });

    render(<WebhookDashboard numeros={[{ id: N1, name: 'Loja Centro' }]} />);

    expect(await screen.findByTestId('erro-ao-carregar')).toBeInTheDocument();
    expect(screen.queryByTestId(`recebidas-24h-${N1}`)).not.toBeInTheDocument();
    expect(screen.queryByText('Nenhuma mensagem recebida ainda neste número.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    await waitFor(() => expect(screen.getByTestId(`recebidas-24h-${N1}`)).toHaveTextContent('3'));
  });

  it('sem número de WhatsApp, diz isso e não pergunta nada ao banco', async () => {
    render(<WebhookDashboard numeros={[]} />);
    expect(await screen.findByText('Nenhum número de WhatsApp nesta Loja ainda.')).toBeInTheDocument();
    expect(rpc).not.toHaveBeenCalled();
    expect(from).not.toHaveBeenCalled();
  });
});
