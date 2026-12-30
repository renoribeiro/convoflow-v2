/**
 * "Sair" sem internet (checkup, frente C2; decisão do dono de 29/12: sair ao
 * menos deste navegador). O supabase-js pede ao servidor para encerrar a
 * sessão, inclusive no `scope: 'local'`; sem rede ele devolve erro e deixava a
 * pessoa conectada. Agora a sessão sai deste navegador, as cópias saem junto e
 * a página abre do zero no login, com o aviso.
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

type Callback = (event: string, session: unknown) => void;
const { mockSignOut, ouvintes, abrirPaginaDoZero, toast } = vi.hoisted(() => ({
  mockSignOut: vi.fn(),
  ouvintes: [] as Callback[],
  abrirPaginaDoZero: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: Callback) => {
        ouvintes.push(cb);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      getSession: () =>
        Promise.resolve({ data: { session: { access_token: 'x.e30.y', user: { id: 'aaaaaaaa-0000-4000-8000-000000000a01' } } } }),
      signInWithPassword: vi.fn(),
      signOut: mockSignOut,
    },
    functions: { invoke: vi.fn().mockResolvedValue({ data: {}, error: null }) },
  },
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock('@/lib/pagina/recarregar', () => ({ abrirPaginaDoZero, recarregarPagina: vi.fn() }));

import { AuthProvider, useAuth } from './AuthContext';
import { CHAVE_DA_SESSAO } from '@/lib/auth/chaveDaSessao';

const cachesDelete = vi.fn().mockResolvedValue(true);
let auth: ReturnType<typeof useAuth> | null = null;
function Espiao() {
  auth = useAuth();
  return null;
}

async function montar() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Espiao />
      </AuthProvider>
    </QueryClientProvider>,
  );
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

beforeEach(() => {
  ouvintes.length = 0;
  mockSignOut.mockReset();
  abrirPaginaDoZero.mockReset();
  toast.mockReset();
  cachesDelete.mockClear();
  vi.stubGlobal('caches', { delete: cachesDelete });
  vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
  window.localStorage.setItem(CHAVE_DA_SESSAO, '{"access_token":"inventado"}');
  window.localStorage.setItem(`${CHAVE_DA_SESSAO}-code-verifier`, 'inventado');
  window.localStorage.setItem('convoflow-active-tenant', 'aaaaaaaa-0000-4000-8000-000000000c01');
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('AuthProvider → Sair', () => {
  it('sem internet: sai deste navegador, apaga as cópias e abre o login com o aviso', async () => {
    mockSignOut.mockResolvedValue({ error: Object.assign(new Error('Failed to fetch'), { name: 'AuthRetryableFetchError', status: 0 }) });
    await montar();
    await act(async () => {
      await auth!.logout();
    });
    expect(window.localStorage.getItem(CHAVE_DA_SESSAO)).toBeNull();
    expect(window.localStorage.getItem(`${CHAVE_DA_SESSAO}-code-verifier`)).toBeNull();
    expect(window.localStorage.getItem('convoflow-active-tenant')).toBeNull();
    expect(cachesDelete).toHaveBeenCalledWith('supabase-cache');
    expect(abrirPaginaDoZero).toHaveBeenCalledWith('/auth?saida=sem-rede');
    // Nada de "Não foi possível sair": a pessoa saiu deste navegador.
    expect(toast).not.toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
  });

  it('com internet: o supabase-js encerra a sessão e a página não abre do zero', async () => {
    mockSignOut.mockResolvedValue({ error: null });
    await montar();
    await act(async () => {
      await auth!.logout();
    });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(abrirPaginaDoZero).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('convoflow-active-tenant')).toBeNull();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Você saiu do ConvoFlow' }));
  });

  it('o supabase-js lança em vez de devolver o erro: sai deste navegador do mesmo jeito', async () => {
    mockSignOut.mockRejectedValue(new TypeError('Failed to fetch'));
    await montar();
    await act(async () => {
      await auth!.logout();
    });
    expect(window.localStorage.getItem(CHAVE_DA_SESSAO)).toBeNull();
    expect(abrirPaginaDoZero).toHaveBeenCalledWith('/auth?saida=sem-rede');
  });
});
