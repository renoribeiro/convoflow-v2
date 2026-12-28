import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Lista de quem recebe os relatos (Superadmin). Se a leitura falhava, o campo
 * abria vazio e "Salvar" trocava a lista inteira pelo que estivesse digitado.
 * Agora: sem leitura que deu certo, nem campo nem Salvar; aviso com "Tentar de
 * novo".
 */

const { estado } = vi.hoisted(() => ({
  estado: {
    falhar: true,
    gravou: vi.fn(),
  },
}));

vi.mock('@/integrations/supabase/client', () => {
  const consulta = () => {
    const c: Record<string, unknown> = {};
    c.select = () => c;
    c.eq = () => c;
    c.maybeSingle = () =>
      Promise.resolve(
        estado.falhar
          ? { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } }
          : { data: { value: { emails: ['suporte@exemplo.com.br'] } }, error: null },
      );
    c.upsert = (linha: unknown) => {
      estado.gravou(linha);
      return Promise.resolve({ error: null });
    };
    return c;
  };
  return { supabase: { from: () => consulta() } };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { BugReportSettings } from './BugReportSettings';

let qc: QueryClient;
function abrir() {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <BugReportSettings />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  estado.falhar = true;
  estado.gravou.mockReset();
});

describe('quem recebe os relatos', () => {
  it('leitura falhou: sem campo e sem Salvar, com aviso e Tentar de novo', async () => {
    abrir();
    expect(await screen.findByTestId('erro-ao-carregar')).toBeInTheDocument();
    expect(screen.getByText(/Não foi possível carregar a lista de quem recebe os relatos/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Emails (um por linha)')).toBeNull();
    expect(screen.queryByRole('button', { name: /Salvar/ })).toBeNull();
    expect(screen.queryByText(/statement timeout/)).toBeNull();
    expect(estado.gravou).not.toHaveBeenCalled();
  });

  it('Tentar de novo lê outra vez e, deu certo, mostra a lista salva', async () => {
    abrir();
    const botao = await screen.findByRole('button', { name: 'Tentar de novo' });
    estado.falhar = false;
    await userEvent.click(botao);
    await waitFor(() => expect(screen.getByLabelText('Emails (um por linha)')).toHaveValue('suporte@exemplo.com.br'));
    expect(screen.queryByTestId('erro-ao-carregar')).toBeNull();
  });

  it('releitura que falha depois de uma boa não tira a lista da tela (lote B)', async () => {
    estado.falhar = false;
    abrir();
    await waitFor(() => expect(screen.getByLabelText('Emails (um por linha)')).toHaveValue('suporte@exemplo.com.br'));
    estado.falhar = true;
    await qc.refetchQueries();
    await waitFor(() => expect(qc.getQueryState(['system-settings', 'bug_report_recipients'])?.status).toBe('error'));
    expect(screen.getByLabelText('Emails (um por linha)')).toHaveValue('suporte@exemplo.com.br');
    expect(screen.queryByTestId('erro-ao-carregar')).toBeNull();
  });

  it('enquanto carrega, também não há campo nem Salvar', () => {
    estado.falhar = false;
    abrir();
    expect(screen.queryByLabelText('Emails (um por linha)')).toBeNull();
    expect(screen.queryByRole('button', { name: /Salvar/ })).toBeNull();
  });
});

describe('agradecimento do relato de problema', () => {
  it('não promete que a equipe já foi avisada', () => {
    const fonte = readFileSync(resolve(__dirname, '../bug-report/BugReportButton.tsx'), 'utf8');
    expect(fonte).not.toMatch(/já foi avisada/);
    expect(fonte).toContain('Recebemos o seu relato.');
  });
});
