/**
 * Computador compartilhado (checkup, frente C1): as cópias de respostas do
 * servidor que o navegador guarda (cache `supabase-cache` do service worker,
 * com contatos, conversas e notificações) saem quando a pessoa sai, quando
 * troca de pessoa, quando a sessão vence, quando o site abre sem sessão e
 * antes de entrar. Não saem a cada volta para a aba (SIGNED_IN repetido) nem
 * ao recarregar com a sessão aberta: aí a cópia ainda é da mesma pessoa.
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

type Callback = (event: string, session: unknown) => void;
const { mockSignIn, ouvintes, sessaoInicial, ordem } = vi.hoisted(() => ({
  mockSignIn: vi.fn(),
  ouvintes: [] as Array<(event: string, session: unknown) => void>,
  sessaoInicial: { atual: null as unknown },
  ordem: [] as string[],
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: Callback) => {
        ouvintes.push(cb);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      getSession: () => Promise.resolve({ data: { session: sessaoInicial.atual } }),
      signInWithPassword: mockSignIn,
      signOut: vi.fn().mockResolvedValue({ error: null }),
    },
    functions: { invoke: vi.fn().mockResolvedValue({ data: {}, error: null }) },
  },
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { AuthProvider, useAuth } from './AuthContext';

const PESSOA_A = 'aaaaaaaa-0000-4000-8000-000000000a01';
const PESSOA_B = 'aaaaaaaa-0000-4000-8000-000000000b01';
const LOJA = 'aaaaaaaa-0000-4000-8000-000000000c01';
const sessao = (userId: string) => ({ access_token: 'x.e30.y', user: { id: userId } });

const cachesDelete = vi.fn();
const deleteDatabase = vi.fn();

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

async function emitir(event: string, session: unknown) {
  await act(async () => {
    ouvintes.at(-1)?.(event, session);
    await new Promise((r) => setTimeout(r, 0));
  });
}

const apagouCopias = () => cachesDelete.mock.calls.some(([nome]) => nome === 'supabase-cache');

beforeEach(() => {
  ouvintes.length = 0;
  ordem.length = 0;
  sessaoInicial.atual = null;
  cachesDelete.mockReset().mockImplementation(async () => {
    ordem.push('apagou');
    return true;
  });
  deleteDatabase.mockReset().mockReturnValue({});
  mockSignIn.mockReset().mockImplementation(async () => {
    ordem.push('entrou');
    return { error: null };
  });
  vi.stubGlobal('caches', { delete: cachesDelete });
  vi.stubGlobal('indexedDB', { deleteDatabase });
  window.localStorage.removeItem('convoflow-active-tenant');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AuthProvider → cópias do servidor no navegador', () => {
  it('site aberto sem sessão: apaga as cópias e o registro delas', async () => {
    await montar();
    expect(apagouCopias()).toBe(true);
    expect(deleteDatabase).toHaveBeenCalledWith('workbox-expiration');
  });

  it('recarregar com a sessão aberta e voltar à aba não apagam', async () => {
    sessaoInicial.atual = sessao(PESSOA_A);
    await montar();
    await emitir('INITIAL_SESSION', sessao(PESSOA_A));
    await emitir('SIGNED_IN', sessao(PESSOA_A));
    await emitir('TOKEN_REFRESHED', sessao(PESSOA_A));
    expect(cachesDelete).not.toHaveBeenCalled();
    expect(deleteDatabase).not.toHaveBeenCalled();
  });

  it('a pessoa sai (ou a sessão vence): apaga as cópias e a Loja escolhida', async () => {
    sessaoInicial.atual = sessao(PESSOA_A);
    await montar();
    await emitir('INITIAL_SESSION', sessao(PESSOA_A));
    window.localStorage.setItem('convoflow-active-tenant', LOJA);
    await emitir('SIGNED_OUT', null);
    expect(apagouCopias()).toBe(true);
    expect(deleteDatabase).toHaveBeenCalledWith('workbox-expiration');
    expect(window.localStorage.getItem('convoflow-active-tenant')).toBeNull();
  });

  it('outra pessoa entra no lugar da primeira: apaga as cópias', async () => {
    sessaoInicial.atual = sessao(PESSOA_A);
    await montar();
    await emitir('INITIAL_SESSION', sessao(PESSOA_A));
    await emitir('SIGNED_IN', sessao(PESSOA_B));
    expect(apagouCopias()).toBe(true);
  });

  it('entrar pela senha apaga as cópias ANTES de pedir a sessão', async () => {
    await montar();
    cachesDelete.mockClear();
    ordem.length = 0;
    await act(async () => {
      await auth!.login('pessoa@example.com', 'senha-inventada');
    });
    expect(ordem).toEqual(['apagou', 'entrou']);
  });

  it('sem Cache Storage (navegador antigo ou modo privado) não quebra', async () => {
    vi.stubGlobal('caches', undefined);
    vi.stubGlobal('indexedDB', undefined);
    await montar();
    await act(async () => {
      await auth!.login('pessoa@example.com', 'senha-inventada');
    });
    expect(mockSignIn).toHaveBeenCalledTimes(1);
  });
});
