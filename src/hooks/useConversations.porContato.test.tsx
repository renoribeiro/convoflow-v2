/**
 * Item 3 da lista de decisões da faxina: `let query` virou `const query` em
 * useConversationByContact. A consulta é a mesma: conversa não arquivada do
 * contato, na Loja, a mais recente.
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const chamadas = vi.hoisted(() => [] as Array<{ metodo: string; args: unknown[] }>);

vi.mock('@/integrations/supabase/client', () => {
  const b: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'order', 'limit']) {
    b[m] = (...args: unknown[]) => {
      chamadas.push({ metodo: m, args });
      return b;
    };
  }
  b.maybeSingle = async () => ({ data: { id: 'conv-1', contact_id: 'contato-1' }, error: null });
  return { supabase: { from: (tabela: string) => (chamadas.push({ metodo: 'from', args: [tabela] }), b) } };
});
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => ({ tenant: { id: 'loja-1' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { useConversationByContact } from './useConversations';

describe('useConversationByContact', () => {
  it('busca a conversa aberta mais recente do contato, na Loja', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useConversationByContact('contato-1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data).toEqual({ id: 'conv-1', contact_id: 'contato-1' });
    const semSelect = chamadas.filter((c) => c.metodo !== 'select');
    expect(semSelect).toEqual([
      { metodo: 'from', args: ['conversations'] },
      { metodo: 'eq', args: ['contact_id', 'contato-1'] },
      { metodo: 'eq', args: ['tenant_id', 'loja-1'] },
      { metodo: 'eq', args: ['is_archived', false] },
      { metodo: 'order', args: ['last_message_at', { ascending: false }] },
      { metodo: 'limit', args: [1] },
    ]);
  });
});
