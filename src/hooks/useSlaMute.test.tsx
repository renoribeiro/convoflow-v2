/**
 * "Parar de sinalizar" (checkup 2026-12, C41; pacote final, D1e): a mensagem de
 * sucesso diz o mesmo que a janela de confirmação, que a conversa deixa de ser
 * sinalizada. Antes ela dizia "marcada como não respondida", o contrário.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

const { sucesso } = vi.hoisted(() => ({ sucesso: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: sucesso, error: vi.fn() } }));
vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({ tenant: { id: 'aaaaaaaa-0000-4000-8000-000000000001' } }),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'aaaaaaaa-0000-4000-8000-000000000002' } }),
}));
vi.mock('@/integrations/supabase/client', () => {
  const fim = { eq: () => fim, then: (ok: (v: unknown) => void) => ok({ error: null }) };
  return { supabase: { from: () => ({ update: () => fim }) } };
});

import { useToggleSlaMute } from './useSlaMute';

function envolver({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe('useToggleSlaMute: mensagem de sucesso', () => {
  beforeEach(() => sucesso.mockClear());

  it('parar de sinalizar: "Conversa não é mais sinalizada."', async () => {
    const { result } = renderHook(() => useToggleSlaMute(), { wrapper: envolver });
    await act(async () => {
      result.current.mutate({ conversationId: 'aaaaaaaa-0000-4000-8000-000000000003', muted: true });
    });
    await waitFor(() => expect(sucesso).toHaveBeenCalledWith('Conversa não é mais sinalizada.'));
  });

  it('voltar a sinalizar: a frase de antes', async () => {
    const { result } = renderHook(() => useToggleSlaMute(), { wrapper: envolver });
    await act(async () => {
      result.current.mutate({ conversationId: 'aaaaaaaa-0000-4000-8000-000000000003', muted: false });
    });
    await waitFor(() => expect(sucesso).toHaveBeenCalledWith('Conversa voltou a ser sinalizada.'));
  });
});
