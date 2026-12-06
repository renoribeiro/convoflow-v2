/**
 * Item 2 da lista de decisões da faxina (docs/FAXINA_ERROS.md): quando o
 * contato não é achado ou a conversa nova volta vazia, o aviso diz o motivo em
 * vez do genérico "Ocorreu um erro ao criar a conversa".
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

type Resposta = { data: unknown; error: unknown };

/** O que cada consulta devolve, na ordem: conversa existente, contato, conversa nova. */
const respostas = vi.hoisted(() => ({
  existente: { data: null, error: null } as Resposta,
  contato: { data: null, error: null } as Resposta,
  nova: { data: null, error: null } as Resposta,
  inseriu: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => {
  const builder = (tabela: string) => {
    let inserindo = false;
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'limit']) b[m] = () => b;
    b.insert = (linha: unknown) => {
      inserindo = true;
      respostas.inseriu(linha);
      return b;
    };
    b.maybeSingle = async () => {
      if (tabela === 'contacts') return respostas.contato;
      return inserindo ? respostas.nova : respostas.existente;
    };
    return b;
  };
  return { supabase: { from: (tabela: string) => builder(tabela) } };
});

const toast = vi.hoisted(() => vi.fn());
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => ({ tenant: { id: 'loja-1' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { useCreateConversation, CONTATO_NAO_EXISTE, CONVERSA_NOVA_VAZIA } from './useConversations';

const montar = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return renderHook(() => useCreateConversation(), { wrapper });
};

describe('useCreateConversation: aviso com o motivo', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    toast.mockClear();
    respostas.inseriu.mockClear();
    respostas.existente = { data: null, error: null };
    respostas.contato = { data: { whatsapp_instance_id: 'inst-1' }, error: null };
    respostas.nova = { data: { id: 'conv-nova' }, error: null };
  });

  it('contato que não existe mais: diz isso e não tenta criar a conversa', async () => {
    respostas.contato = { data: null, error: null };
    const { result } = montar();
    act(() => result.current.mutate('contato-apagado'));
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(result.current.error?.message).toBe('Esse contato não existe mais.');
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: CONTATO_NAO_EXISTE, variant: 'destructive' }),
    );
    expect(respostas.inseriu).not.toHaveBeenCalled();
  });

  it('conversa nova que volta vazia: aviso claro, sem o genérico', async () => {
    respostas.nova = { data: null, error: null };
    const { result } = montar();
    act(() => result.current.mutate('contato-1'));
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: CONVERSA_NOVA_VAZIA, variant: 'destructive' }),
    );
    expect(CONVERSA_NOVA_VAZIA).not.toMatch(/Ocorreu um erro/);
  });

  it('caminho normal continua igual: cria e devolve o id', async () => {
    const { result } = montar();
    act(() => result.current.mutate('contato-1'));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBe('conv-nova');
    expect(respostas.inseriu).toHaveBeenCalledWith(
      expect.objectContaining({ contact_id: 'contato-1', whatsapp_instance_id: 'inst-1', tenant_id: 'loja-1' }),
    );
    expect(toast).not.toHaveBeenCalled();
  });

  it('conversa que já existe: devolve a dela, sem criar', async () => {
    respostas.existente = { data: { id: 'conv-velha' }, error: null };
    const { result } = montar();
    act(() => result.current.mutate('contato-1'));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toBe('conv-velha');
    expect(respostas.inseriu).not.toHaveBeenCalled();
  });

  it('erro do banco continua com o aviso genérico', async () => {
    respostas.nova = { data: null, error: { message: 'duplicate key', code: '23505' } };
    const { result } = montar();
    act(() => result.current.mutate('contato-1'));
    await waitFor(() => expect(result.current.isError).toBe(true));

    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Ocorreu um erro ao criar a conversa. Tente novamente.' }),
    );
  });
});
