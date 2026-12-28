import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { RespostaDoPainel } from '@/lib/dashboard/precisaDeAtencao';

/**
 * Checkup 2026-12, C19 (lote D): o painel nunca diz que está tudo em dia sem
 * ter lido. Antes, uma leitura que falhava virava "Tudo em dia!".
 */

let tenantAberto: { id: string } | null = { id: 'loja-1' };
let superadmin = false;
vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({ tenant: tenantAberto }),
  useIsSuperAdmin: () => superadmin,
}));

type Resposta = RespostaDoPainel | 'falha' | 'sem_permissao';
let respostas: Record<string, Resposta> = {};
const rpc = vi.fn(async (_fn: string, args: { p_tipo: string }) => {
  const r = respostas[args.p_tipo];
  if (r === 'falha') return { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
  if (r === 'sem_permissao') return { data: null, error: { code: '42501', message: 'Você não tem acesso a esta Loja.' } };
  return { data: r, error: null };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (fn: string, args: { p_tipo: string }) => rpc(fn, args), from: vi.fn() },
}));

import { AttentionPanel } from './AttentionPanel';
import { shouldRetry } from '@/lib/queryClient';

const vazio = (abaixo: number | null = null): RespostaDoPainel => ({ total: 0, abaixo_do_prazo: abaixo, itens: [] });

const renderPainel = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AttentionPanel />
      </MemoryRouter>
    </QueryClientProvider>,
  );
};

describe('Painel "Precisa de Atenção"', () => {
  beforeEach(() => {
    rpc.mockClear();
    respostas = {};
    tenantAberto = { id: 'loja-1' };
    superadmin = false;
  });

  it('vazio de verdade: as três leituras vieram e não há nada', async () => {
    respostas = { no_reply: vazio(0), overdue_followup: vazio(), stalled_contact: vazio() };
    renderPainel();
    expect(await screen.findByText('Nada esperando agora.')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Nenhuma conversa sem resposta de uma pessoa há mais de 2 horas, nenhum follow up atrasado e nenhum contato parado há mais de 7 dias.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('painel-abaixo-do-prazo')).toBeNull();
    expect(screen.queryByText('Tudo em dia!')).toBeNull();
  });

  it('vazio, mas com conversa esperando há menos de 2 horas: diz isso (o cartão conta ela)', async () => {
    respostas = { no_reply: vazio(2), overdue_followup: vazio(), stalled_contact: vazio() };
    renderPainel();
    expect(await screen.findByTestId('painel-abaixo-do-prazo')).toHaveTextContent(
      'Agora, 2 conversas esperam resposta há menos de 2 horas.',
    );
  });

  it('servidor fora: o erro com "Tentar de novo", nunca o texto de vazio', async () => {
    respostas = { no_reply: 'falha', overdue_followup: 'falha', stalled_contact: 'falha' };
    renderPainel();
    expect(await screen.findByText('Não foi possível ver o que precisa de atenção.')).toBeInTheDocument();
    expect(screen.queryByText('Nada esperando agora.')).toBeNull();
    expect(screen.queryByText('Tudo em dia!')).toBeNull();

    // Volta: "Tentar de novo" lê de novo e o painel fica certo.
    respostas = { no_reply: vazio(0), overdue_followup: vazio(), stalled_contact: vazio() };
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Nada esperando agora.')).toBeInTheDocument();
  });

  it('uma leitura falhou: mostra o que veio e diz o que falta, sem o texto de vazio', async () => {
    respostas = {
      no_reply: {
        total: 89,
        abaixo_do_prazo: 1,
        itens: [{ ref_id: 'c1', contato_id: 'k1', contato_nome: 'Cliente Exemplo', desde: '2026-12-20T10:00:00Z', detalhe: null }],
      },
      overdue_followup: vazio(),
      stalled_contact: 'falha',
    };
    renderPainel();
    expect(await screen.findByText('Cliente Exemplo')).toBeInTheDocument();
    expect(screen.getByTestId('painel-parcial')).toHaveTextContent('Não foi possível ver os contatos parados no funil.');
    expect(screen.queryByText('Nada esperando agora.')).toBeNull();
    // O selo é o total real da leitura, não o que coube no painel.
    expect(screen.getByText('89')).toBeInTheDocument();
  });

  it('duas leituras falharam e a outra veio vazia: só o aviso do que falta', async () => {
    respostas = { no_reply: 'falha', overdue_followup: vazio(), stalled_contact: 'falha' };
    renderPainel();
    expect(await screen.findByTestId('painel-parcial')).toHaveTextContent(
      'Não foi possível ver as conversas sem resposta e os contatos parados no funil.',
    );
    expect(screen.queryByText('Nada esperando agora.')).toBeNull();
  });

  it('junta os três tipos do mais antigo para o mais novo, no máximo 5', async () => {
    const item = (id: string, nome: string, desde: string) => ({ ref_id: id, contato_id: id, contato_nome: nome, desde, detalhe: null });
    respostas = {
      no_reply: { total: 3, abaixo_do_prazo: 0, itens: [item('a', 'Conversa 2', '2026-12-20T02:00:00Z'), item('b', 'Conversa 5', '2026-12-20T05:00:00Z'), item('c', 'Conversa 6', '2026-12-20T06:00:00Z')] },
      overdue_followup: { total: 2, abaixo_do_prazo: null, itens: [item('d', 'Follow 1', '2026-12-20T01:00:00Z'), item('e', 'Follow 4', '2026-12-20T04:00:00Z')] },
      stalled_contact: { total: 1, abaixo_do_prazo: null, itens: [item('f', 'Parado 3', '2026-12-20T03:00:00Z')] },
    };
    renderPainel();
    await screen.findByText('Follow 1');
    const nomes = screen.getAllByText(/^(Conversa|Follow|Parado) \d$/).map((n) => n.textContent);
    expect(nomes).toEqual(['Follow 1', 'Conversa 2', 'Parado 3', 'Follow 4', 'Conversa 5']);
    expect(screen.getByText('6')).toBeInTheDocument();
  });

  it('Superadmin sem Conta escolhida: pede para escolher, nunca "Nada esperando agora"', async () => {
    superadmin = true;
    tenantAberto = null;
    renderPainel();
    expect(await screen.findByText('Nenhuma Conta escolhida.')).toBeInTheDocument();
    expect(screen.getByText('Escolha uma Conta no topo da tela para ver o que precisa de atenção.')).toBeInTheDocument();
    expect(screen.queryByText('Nada esperando agora.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('Superadmin com Conta: não pede as conversas e explica, sem "Tentar de novo"', async () => {
    superadmin = true;
    respostas = { no_reply: 'sem_permissao', overdue_followup: vazio(), stalled_contact: vazio() };
    renderPainel();
    expect(await screen.findByText('Nada esperando agora.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum follow up atrasado e nenhum contato parado há mais de 7 dias.')).toBeInTheDocument();
    expect(screen.getByTestId('painel-conversas-ocultas')).toHaveTextContent(
      'As conversas sem resposta só aparecem para quem é da Conta.',
    );
    expect(screen.queryByTestId('painel-parcial')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    expect(rpc.mock.calls.map((c) => c[1].p_tipo).sort()).toEqual(['overdue_followup', 'stalled_contact']);
  });

  it('recusa por permissão não é repetida sozinha; erro passageiro tenta até 3 vezes', async () => {
    respostas = { no_reply: 'sem_permissao', overdue_followup: 'falha', stalled_contact: vazio() };
    // A regra de verdade do site (shouldRetry), sem a espera entre as tentativas.
    const qc = new QueryClient({ defaultOptions: { queries: { retry: shouldRetry, retryDelay: 0 } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <AttentionPanel />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByTestId('painel-parcial')).toBeInTheDocument();
    const chamadas = (tipo: string) => rpc.mock.calls.filter((c) => c[1].p_tipo === tipo).length;
    expect(chamadas('no_reply')).toBe(1);
    expect(chamadas('overdue_followup')).toBe(4);
  });

  it('pede ao banco os três tipos da Loja aberta', async () => {
    respostas = { no_reply: vazio(0), overdue_followup: vazio(), stalled_contact: vazio() };
    renderPainel();
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
    expect(rpc.mock.calls.map((c) => c[1].p_tipo).sort()).toEqual(['no_reply', 'overdue_followup', 'stalled_contact']);
    expect(rpc.mock.calls.every((c) => c[0] === 'painel_precisa_de_atencao' && (c[1] as any).p_tenant_id === 'loja-1')).toBe(true);
  });
});
