/**
 * AuthContext e o checkup 2026-12, item 3:
 *   - S02: sessão de nível 1 de quem tem celular confirmado fica escondida do
 *     site até o código; o login não diz "Login realizado" antes dele;
 *   - S09: sessão que termina sem a pessoa pedir deixa o aviso (com os textos
 *     da tela); o "Sair" não deixa; abrir o site com uma sessão guardada que
 *     o servidor não aceita mais também deixa;
 *   - S04: a resposta do "não sou um robô" vai junto com a senha.
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

type Callback = (event: string, session: unknown) => void;
const { ouvintes, mockSignIn, mockSignOut, mockGetSession, mockChallenge, toast } = vi.hoisted(() => {
  // Uma sessão guardada ANTES de o AuthContext carregar (o site abrindo).
  window.localStorage.setItem('convoflow-auth', '{"access_token":"inventado"}');
  return {
    ouvintes: [] as Callback[],
    mockSignIn: vi.fn(),
    mockSignOut: vi.fn(),
    mockGetSession: vi.fn(),
    mockChallenge: vi.fn(),
    toast: vi.fn(),
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: Callback) => {
        ouvintes.push(cb);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      getSession: mockGetSession,
      signInWithPassword: mockSignIn,
      signOut: mockSignOut,
      mfa: { challengeAndVerify: mockChallenge },
    },
    functions: { invoke: vi.fn().mockResolvedValue({ data: {}, error: null }) },
  },
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));
vi.mock('@/lib/pagina/recarregar', () => ({ abrirPaginaDoZero: vi.fn(), recarregarPagina: vi.fn() }));
vi.mock('@/lib/pwa/copiasDoServidor', () => ({ apagarCopiasDoServidor: vi.fn().mockResolvedValue(undefined) }));

import { AuthProvider, useAuth, useTemSessao } from './AuthContext';
import { descartarAvisoDeSessao, lerAvisoDeSessao } from '@/lib/auth/sessaoTerminou';

const token = (aal: string) => `h.${btoa(JSON.stringify({ aal }))}.s`;
const USUARIO = 'aaaaaaaa-0000-4000-8000-000000000a01';
const sessao = (aal: string, comCelular: boolean) => ({
  access_token: token(aal),
  user: {
    id: USUARIO,
    email: 'pessoa@example.com',
    factors: comCelular
      ? [{ id: 'aaaaaaaa-0000-4000-8000-00000000f001', factor_type: 'totp', status: 'verified', created_at: '', updated_at: '' }]
      : [],
  },
});

let auth: ReturnType<typeof useAuth> | null = null;
let temSessao: boolean | null = null;
function Espiao() {
  auth = useAuth();
  temSessao = useTemSessao();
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

const emitir = async (evento: string, s: unknown) => {
  await act(async () => {
    ouvintes.forEach((cb) => cb(evento, s));
  });
};

beforeEach(() => {
  ouvintes.length = 0;
  mockSignIn.mockReset();
  mockSignOut.mockReset().mockResolvedValue({ error: null });
  mockGetSession.mockReset().mockResolvedValue({ data: { session: null } });
  mockChallenge.mockReset();
  toast.mockReset();
  descartarAvisoDeSessao();
  vi.stubGlobal('caches', { delete: vi.fn().mockResolvedValue(true) });
  vi.stubGlobal('indexedDB', { deleteDatabase: vi.fn() });
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('abrir o site com sessão guardada que não vale mais (S09)', () => {
  it('deixa o aviso de sessão terminada, sem textos', async () => {
    await montar();
    expect(lerAvisoDeSessao()).toEqual({ textos: [] });
  });
});

describe('segundo passo (S02)', () => {
  it('nível 1 com celular: o site não vê a sessão, e a tela do código aparece', async () => {
    await montar();
    await emitir('SIGNED_IN', sessao('aal1', true));
    expect(auth!.session).toBeNull();
    expect(auth!.user).toBeNull();
    expect(temSessao).toBe(false);
    expect(auth!.segundoPasso.pendente).toBe(true);
  });

  it('depois do código (nível 2), a sessão aparece', async () => {
    await montar();
    await emitir('SIGNED_IN', sessao('aal1', true));
    await emitir('MFA_CHALLENGE_VERIFIED', sessao('aal2', true));
    expect(auth!.session).not.toBeNull();
    expect(auth!.segundoPasso.pendente).toBe(false);
  });

  it('sem celular, nível 1 é a sessão normal', async () => {
    await montar();
    await emitir('SIGNED_IN', sessao('aal1', false));
    expect(auth!.session).not.toBeNull();
    expect(auth!.segundoPasso.pendente).toBe(false);
  });

  it('suspenso (troca de senha em andamento), a sessão de nível 1 continua visível', async () => {
    await montar();
    await emitir('SIGNED_IN', sessao('aal2', true));
    await act(async () => auth!.suspenderSegundoPasso(true));
    await emitir('SIGNED_IN', sessao('aal1', true));
    expect(auth!.session).not.toBeNull();
    await act(async () => auth!.suspenderSegundoPasso(false));
    expect(auth!.session).toBeNull();
  });

  it('login de quem tem celular não diz "Login realizado" antes do código', async () => {
    mockSignIn.mockResolvedValue({ data: { session: sessao('aal1', true) }, error: null });
    await montar();
    await act(async () => {
      await auth!.login('pessoa@example.com', 'senha-inventada');
    });
    expect(toast).not.toHaveBeenCalled();
  });

  it('confirmarCodigo confere no celular da sessão', async () => {
    mockChallenge.mockResolvedValue({ error: null });
    await montar();
    await emitir('SIGNED_IN', sessao('aal1', true));
    let falha: string | null = 'nao rodou';
    await act(async () => {
      falha = await auth!.confirmarCodigo('123456');
    });
    expect(falha).toBeNull();
    expect(mockChallenge).toHaveBeenCalledWith({ factorId: 'aaaaaaaa-0000-4000-8000-00000000f001', code: '123456' });
  });
});

describe('"não sou um robô" no login (S04)', () => {
  it('manda a resposta junto com a senha', async () => {
    mockSignIn.mockResolvedValue({ data: { session: sessao('aal1', false) }, error: null });
    await montar();
    await act(async () => {
      await auth!.login('pessoa@example.com', 'senha-inventada', 'resposta-inventada');
    });
    expect(mockSignIn).toHaveBeenCalledWith({
      email: 'pessoa@example.com',
      password: 'senha-inventada',
      options: { captchaToken: 'resposta-inventada' },
    });
  });

  it('sem resposta (sem chave do site), o pedido é o de antes', async () => {
    mockSignIn.mockResolvedValue({ data: { session: sessao('aal1', false) }, error: null });
    await montar();
    await act(async () => {
      await auth!.login('pessoa@example.com', 'senha-inventada');
    });
    expect(mockSignIn).toHaveBeenCalledWith({ email: 'pessoa@example.com', password: 'senha-inventada' });
  });
});

describe('sessão que termina com a tela aberta (S09)', () => {
  it('sem ninguém pedir: guarda o aviso e o texto que estava escrito', async () => {
    await montar();
    await emitir('SIGNED_IN', sessao('aal1', false));
    descartarAvisoDeSessao();
    document.body.innerHTML = '<textarea aria-label="Mensagem">Texto inventado em andamento</textarea>';
    await emitir('SIGNED_OUT', null);
    expect(lerAvisoDeSessao()).toEqual({ textos: [{ rotulo: 'Mensagem', texto: 'Texto inventado em andamento' }] });
  });

  it('pelo "Sair": nenhum aviso', async () => {
    mockSignOut.mockImplementation(async () => {
      ouvintes.forEach((cb) => cb('SIGNED_OUT', null));
      return { error: null };
    });
    await montar();
    await emitir('SIGNED_IN', sessao('aal1', false));
    descartarAvisoDeSessao();
    await act(async () => {
      await auth!.logout();
    });
    expect(lerAvisoDeSessao()).toBeNull();
  });

  it('entrar de novo apaga o aviso', async () => {
    await montar();
    await emitir('SIGNED_IN', sessao('aal1', false));
    await emitir('SIGNED_OUT', null);
    expect(lerAvisoDeSessao()).not.toBeNull();
    await emitir('SIGNED_IN', sessao('aal1', false));
    expect(lerAvisoDeSessao()).toBeNull();
  });
});
