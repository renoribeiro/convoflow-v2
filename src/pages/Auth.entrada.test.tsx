/**
 * Tela de entrar e o checkup 2026-12, item 3:
 *   - S04: com a chave do site, a resposta do "não sou um robô" vai junto com
 *     a senha, e cada resposta serve uma vez; sem resposta ainda, espera;
 *     bloqueado (script não carrega), avisa e deixa tentar;
 *   - S02: senha certa de quem tem celular leva ao campo do código;
 *   - S09: sessão que terminou sozinha mostra o porquê e os textos, com Copiar.
 */
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { mockLogin, mockConfirmar, mockReset, estado, modoDoWidget } = vi.hoisted(() => ({
  mockLogin: vi.fn(),
  mockConfirmar: vi.fn(),
  mockReset: vi.fn(),
  estado: { pendente: false },
  modoDoWidget: { valor: 'resposta' as 'resposta' | 'demora' | 'bloqueado' },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    login: mockLogin,
    logout: vi.fn(),
    session: null,
    segundoPasso: { pendente: estado.pendente, celulares: [] },
    confirmarCodigo: mockConfirmar,
  }),
}));
vi.mock('@/components/maintenance/MaintenanceLoginNotice', () => ({ MaintenanceLoginNotice: () => null }));
vi.mock('@/components/signup/TurnstileWidget', async () => {
  const R = await import('react');
  const TurnstileWidget = R.forwardRef(
    (props: { onToken(t: string | null): void; onLoadError?(): void }, ref: React.Ref<{ reset(): void }>) => {
      R.useImperativeHandle(ref, () => ({
        reset: () => {
          mockReset();
          props.onToken(null);
          props.onToken('resposta-2');
        },
      }));
      R.useEffect(() => {
        if (modoDoWidget.valor === 'resposta') props.onToken('resposta-1');
        if (modoDoWidget.valor === 'bloqueado') props.onLoadError?.();
      }, []);
      return R.createElement('div', { 'data-testid': 'turnstile' });
    },
  );
  return { TurnstileWidget };
});

import { Auth } from './Auth';
import { env } from '@/lib/env';
import { VERIFICACAO_ESPERANDO, VERIFICACAO_NAO_CARREGOU } from '@/lib/auth/verificacaoHumana';
import { descartarAvisoDeSessao, registrarSessaoTerminada, SESSAO_TERMINOU_TITULO } from '@/lib/auth/sessaoTerminou';
import { CODIGO_DO_CELULAR_TITULO } from '@/components/auth/CodigoDoCelular';

const getOriginal = env.get.bind(env);
let siteKey: string | undefined = 'chave-do-site-de-teste';

const abrir = () =>
  render(
    <MemoryRouter initialEntries={['/auth']}>
      <Auth />
    </MemoryRouter>,
  );

const entrar = () => {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'pessoa@example.com' } });
  fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha-inventada' } });
  fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
};

beforeEach(() => {
  vi.clearAllMocks();
  estado.pendente = false;
  modoDoWidget.valor = 'resposta';
  siteKey = 'chave-do-site-de-teste';
  mockLogin.mockResolvedValue(undefined);
  vi.spyOn(env, 'get').mockImplementation(((k: Parameters<typeof env.get>[0]) =>
    k === 'TURNSTILE_SITE_KEY' ? siteKey : getOriginal(k)) as typeof env.get);
});

afterEach(() => {
  vi.restoreAllMocks();
  descartarAvisoDeSessao();
});

describe('não sou um robô (S04)', () => {
  it('a resposta vai junto com a senha, e depois o widget recomeça', async () => {
    abrir();
    entrar();
    await waitFor(() => expect(mockLogin).toHaveBeenCalledWith('pessoa@example.com', 'senha-inventada', 'resposta-1'));
    await waitFor(() => expect(mockReset).toHaveBeenCalledTimes(1));
  });

  it('sem resposta ainda: espera e não manda', async () => {
    modoDoWidget.valor = 'demora';
    abrir();
    entrar();
    expect(await screen.findByText(VERIFICACAO_ESPERANDO)).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('bloqueado: avisa em português e deixa tentar (o servidor decide)', async () => {
    modoDoWidget.valor = 'bloqueado';
    abrir();
    expect(await screen.findByText(VERIFICACAO_NAO_CARREGOU)).toBeInTheDocument();
    entrar();
    await waitFor(() => expect(mockLogin).toHaveBeenCalledWith('pessoa@example.com', 'senha-inventada', undefined));
  });

  it('sem a chave do site: nenhum widget, e a entrada é a de antes', async () => {
    siteKey = undefined;
    abrir();
    expect(screen.queryByTestId('turnstile')).toBeNull();
    entrar();
    await waitFor(() => expect(mockLogin).toHaveBeenCalledWith('pessoa@example.com', 'senha-inventada', undefined));
  });
});

describe('código do celular (S02)', () => {
  it('senha certa de quem tem celular: aparece o campo do código, sem o formulário da senha', async () => {
    estado.pendente = true;
    mockConfirmar.mockResolvedValue(null);
    abrir();
    expect(screen.getByText(CODIGO_DO_CELULAR_TITULO)).toBeInTheDocument();
    expect(screen.queryByLabelText('Senha')).toBeNull();
    fireEvent.change(screen.getByLabelText('Código do aplicativo'), { target: { value: '12 34 56' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(mockConfirmar).toHaveBeenCalledWith('123456'));
  });

  it('código errado mostra a frase e limpa o campo', async () => {
    estado.pendente = true;
    mockConfirmar.mockResolvedValue('Código errado ou vencido.');
    abrir();
    fireEvent.change(screen.getByLabelText('Código do aplicativo'), { target: { value: '111111' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(await screen.findByText('Código errado ou vencido.')).toBeInTheDocument();
    expect((screen.getByLabelText('Código do aplicativo') as HTMLInputElement).value).toBe('');
  });
});

describe('sessão que terminou (S09)', () => {
  it('mostra o porquê e o texto que estava sendo escrito, com Copiar', async () => {
    const escrever = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: escrever } });
    registrarSessaoTerminada([{ rotulo: 'Mensagem', texto: 'Texto inventado em andamento' }]);
    abrir();
    expect(screen.getByText(SESSAO_TERMINOU_TITULO)).toBeInTheDocument();
    expect(screen.getByText(/7 dias sem usar/)).toBeInTheDocument();
    expect(screen.getByText('Texto inventado em andamento')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar: Mensagem' }));
    await waitFor(() => expect(escrever).toHaveBeenCalledWith('Texto inventado em andamento'));
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }));
    expect(screen.queryByText(SESSAO_TERMINOU_TITULO)).toBeNull();
    vi.unstubAllGlobals();
  });
});
