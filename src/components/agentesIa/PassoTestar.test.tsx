/**
 * Passo 6, "Testar e ligar": sem IA configurada tudo travado; com tudo certo,
 * a conversa de teste e o botão Ligar; e o que falta, dito na tela.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AgenteIa } from '@/hooks/useAgentesIa';

const servidor = vi.hoisted(() => ({
  situacao: { ligado: false, bloqueios: [] as string[] } as unknown,
  resposta: { ok: true, acao: 'responder', texto: 'Abrimos sim!' } as unknown,
  invoke: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: servidor.rpc, functions: { invoke: servidor.invoke } } }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { PassoTestar } from './PassoTestar';

const AGENTE = {
  id: 'aaaaaaaa-0000-4000-8000-000000000301',
  tenant_id: 'aaaaaaaa-0000-4000-8000-000000000302',
  nome: 'Bia',
  ligado: false,
  modo_sugestao: true,
} as unknown as AgenteIa;

const montar = (agente: Partial<AgenteIa> = {}, podeEditar = true) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PassoTestar agente={{ ...AGENTE, ...agente }} podeEditar={podeEditar} />
    </QueryClientProvider>,
  );
const escrever = (texto: string) => {
  fireEvent.change(screen.getByLabelText('Mensagem de teste'), { target: { value: texto } });
  fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem de teste' }));
};

beforeEach(() => {
  vi.clearAllMocks();
  servidor.situacao = { ligado: false, bloqueios: [] };
  servidor.resposta = { ok: true, acao: 'responder', texto: 'Abrimos sim!' };
  servidor.rpc.mockImplementation(async (nome: string) => ({ data: nome === 'agente_ia_situacao' ? servidor.situacao : true, error: null }));
  servidor.invoke.mockImplementation(async () => ({ data: servidor.resposta, error: null }));
});

describe('Testar e ligar', () => {
  it('"IA não configurada": teste e Ligar travados', async () => {
    servidor.situacao = { ligado: false, bloqueios: ['ia_nao_configurada', 'sem_teto'] };
    montar();
    expect(await screen.findByTestId('ia-nao-configurada')).toHaveTextContent('IA não configurada');
    expect(screen.getByTestId('falta-para-ligar')).toHaveTextContent('Falta definir o limite de gasto por mês');
    expect(screen.getByLabelText('Mensagem de teste')).toBeDisabled();
    expect(screen.getByTestId('botao-ligar')).toBeDisabled();
  });

  it('tudo certo: conversa com o agente pela função de teste e liga', async () => {
    montar();
    await waitFor(() => expect(screen.getByTestId('botao-ligar')).toBeEnabled());
    escrever('Abrem sábado?');
    expect(await screen.findByText('Abrimos sim!')).toBeInTheDocument();
    expect(servidor.invoke).toHaveBeenCalledWith('agente-ia-teste', {
      body: { agente_id: AGENTE.id, conversa: [{ de: 'cliente', texto: 'Abrem sábado?' }] },
    });
    fireEvent.click(screen.getByTestId('botao-ligar'));
    await waitFor(() => expect(servidor.rpc).toHaveBeenCalledWith('agente_ia_ligar', { p_agente: AGENTE.id, p_ligado: true }));
  });

  it('quando ele passaria a conversa, a tela diz por quê', async () => {
    servidor.resposta = { ok: true, acao: 'passar', motivo: 'pediu_pessoa', frase: 'O cliente pediu para falar com uma pessoa', texto: 'Vou chamar a equipe.' };
    montar();
    await waitFor(() => expect(screen.getByLabelText('Mensagem de teste')).toBeEnabled());
    escrever('quero um atendente');
    expect(await screen.findByText(/Aqui ele passa a conversa para a equipe\. O cliente pediu para falar com uma pessoa\./)).toBeInTheDocument();
  });

  it('falhou: a pergunta volta para o campo', async () => {
    servidor.resposta = { ok: false, error: 'Não deu.' };
    montar();
    await waitFor(() => expect(screen.getByLabelText('Mensagem de teste')).toBeEnabled());
    escrever('Oi');
    await waitFor(() => expect(screen.getByLabelText('Mensagem de teste')).toHaveValue('Oi'));
    expect(screen.queryByTestId('falas-do-teste')).toBeNull();
  });

  it('Atendente vê, sem testar nem ligar', async () => {
    montar({}, false);
    await waitFor(() => expect(servidor.rpc).toHaveBeenCalled());
    expect(screen.getByLabelText('Mensagem de teste')).toBeDisabled();
    expect(screen.queryByTestId('botao-ligar')).toBeNull();
  });

  it('ligado com problema: diz o porquê e deixa desligar', async () => {
    servidor.situacao = { ligado: true, bloqueios: ['teto_atingido'] };
    montar({ ligado: true });
    expect(await screen.findByTestId('falta-para-ligar')).toHaveTextContent('não responde porque');
    expect(screen.getByTestId('botao-ligar')).toHaveTextContent('Desligar');
    expect(screen.getByTestId('botao-ligar')).toBeEnabled();
  });
});
