/**
 * Configurações › Segurança › "Código do celular na entrada" (S02).
 * Cadastrar mais de um celular, confirmar com o primeiro código, remover, e o
 * segredo do QR Code fora do log.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const { mockList, mockEnroll, mockChallenge, mockUnenroll, mockRefresh, mockLogWarn } = vi.hoisted(() => ({
  mockList: vi.fn(),
  mockEnroll: vi.fn(),
  mockChallenge: vi.fn(),
  mockUnenroll: vi.fn(),
  mockRefresh: vi.fn(),
  mockLogWarn: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      mfa: { listFactors: mockList, enroll: mockEnroll, challengeAndVerify: mockChallenge, unenroll: mockUnenroll },
      refreshSession: mockRefresh,
    },
  },
}));
let papel = 'gerente';
vi.mock('@/contexts/TenantContext', () => ({ useRole: () => papel }));
vi.mock('@/lib/logger', () => ({ logger: { warn: mockLogWarn, error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import {
  CELULAR_AVISO_SUPERADMIN,
  CELULAR_CADASTRADO,
  CELULAR_NOME_REPETIDO,
  CELULAR_RECOMENDA_RESERVA,
  CELULAR_REMOVIDO,
  SegundoPassoSettings,
} from './SegundoPassoSettings';

const fator = (id: string, nome: string, status: 'verified' | 'unverified' = 'verified') => ({
  id,
  friendly_name: nome,
  factor_type: 'totp',
  status,
  created_at: '',
  updated_at: '',
});

let fatores: ReturnType<typeof fator>[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  papel = 'gerente';
  fatores = [];
  mockList.mockImplementation(async () => ({ data: { all: fatores, totp: fatores.filter((f) => f.status === 'verified'), phone: [] }, error: null }));
  mockEnroll.mockResolvedValue({
    data: { id: 'aaaaaaaa-0000-4000-8000-00000000f009', type: 'totp', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg/>', secret: 'SEGREDOINVENTADO', uri: 'otpauth://x' } },
    error: null,
  });
  mockChallenge.mockResolvedValue({ error: null });
  mockUnenroll.mockResolvedValue({ data: {}, error: null });
  mockRefresh.mockResolvedValue({ data: {}, error: null });
});

describe('Código do celular na entrada', () => {
  it('sem celular: diz que entra só com a senha e oferece cadastrar', async () => {
    render(<SegundoPassoSettings />);
    expect(await screen.findByText(/Nenhum celular cadastrado/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Cadastrar celular/ })).toBeInTheDocument();
  });

  it('cadastra: QR Code, chave, código e a confirmação', async () => {
    render(<SegundoPassoSettings />);
    fireEvent.change(await screen.findByLabelText(/Nome do aparelho/), { target: { value: 'Meu celular' } });
    fireEvent.click(screen.getByRole('button', { name: /Cadastrar celular/ }));
    expect(await screen.findByAltText(/QR Code/)).toHaveAttribute('src', 'data:image/svg+xml;utf-8,<svg/>');
    expect(mockEnroll).toHaveBeenCalledWith({ factorType: 'totp', friendlyName: 'Meu celular', issuer: 'ConvoFlow' });
    expect((screen.getByLabelText(/Digite esta chave/) as HTMLInputElement).value).toBe('SEGREDOINVENTADO');

    fatores = [fator('aaaaaaaa-0000-4000-8000-00000000f009', 'Meu celular')];
    fireEvent.change(screen.getByLabelText('Código que apareceu no aplicativo'), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar celular' }));
    expect(await screen.findByText(CELULAR_CADASTRADO)).toBeInTheDocument();
    expect(mockChallenge).toHaveBeenCalledWith({ factorId: 'aaaaaaaa-0000-4000-8000-00000000f009', code: '123456' });
    // Com um só, recomenda o reserva.
    expect(screen.getByText(CELULAR_RECOMENDA_RESERVA)).toBeInTheDocument();
    // O segredo nunca vai para o log.
    expect(JSON.stringify(mockLogWarn.mock.calls)).not.toContain('SEGREDOINVENTADO');
  });

  it('com um celular, cadastra um segundo (mais de um vale)', async () => {
    fatores = [fator('aaaaaaaa-0000-4000-8000-00000000f001', 'Celular 1')];
    render(<SegundoPassoSettings />);
    fireEvent.click(await screen.findByRole('button', { name: /Cadastrar outro celular/ }));
    await waitFor(() => expect(mockEnroll).toHaveBeenCalledWith(expect.objectContaining({ friendlyName: 'Celular 2' })));
  });

  it('nome repetido não chega ao servidor', async () => {
    fatores = [fator('aaaaaaaa-0000-4000-8000-00000000f001', 'Celular 1')];
    render(<SegundoPassoSettings />);
    fireEvent.change(await screen.findByLabelText(/Nome do aparelho/), { target: { value: 'Celular 1' } });
    fireEvent.click(screen.getByRole('button', { name: /Cadastrar outro celular/ }));
    expect(await screen.findByText(CELULAR_NOME_REPETIDO)).toBeInTheDocument();
    expect(mockEnroll).not.toHaveBeenCalled();
  });

  it('cadastro pela metade sai antes de começar outro', async () => {
    fatores = [fator('aaaaaaaa-0000-4000-8000-00000000f002', 'Celular 1', 'unverified')];
    render(<SegundoPassoSettings />);
    fireEvent.click(await screen.findByRole('button', { name: /Cadastrar celular/ }));
    await waitFor(() => expect(mockEnroll).toHaveBeenCalled());
    expect(mockUnenroll).toHaveBeenCalledWith({ factorId: 'aaaaaaaa-0000-4000-8000-00000000f002' });
    expect(mockUnenroll.mock.invocationCallOrder[0]).toBeLessThan(mockEnroll.mock.invocationCallOrder[0] ?? 0);
  });

  it('remove com confirmação e atualiza a sessão', async () => {
    fatores = [fator('aaaaaaaa-0000-4000-8000-00000000f001', 'Celular 1'), fator('aaaaaaaa-0000-4000-8000-00000000f003', 'Tablet')];
    render(<SegundoPassoSettings />);
    const botoes = await screen.findAllByRole('button', { name: /^Remover$/ });
    fireEvent.click(botoes[1]!);
    fatores = [fatores[0]!];
    fireEvent.click(screen.getByRole('button', { name: 'Remover este celular' }));
    expect(await screen.findByText(CELULAR_REMOVIDO)).toBeInTheDocument();
    expect(mockUnenroll).toHaveBeenCalledWith({ factorId: 'aaaaaaaa-0000-4000-8000-00000000f003' });
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('Superadmin com menos de dois celulares vê o aviso', async () => {
    papel = 'superadmin';
    render(<SegundoPassoSettings />);
    expect(await screen.findByText(CELULAR_AVISO_SUPERADMIN)).toBeInTheDocument();
  });
});
