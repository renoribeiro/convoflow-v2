import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

/** Sequências: leitura que falhou não vira "Nenhuma sequência criada" (checkup 2026-12, lote B). */

const { estado } = vi.hoisted(() => ({
  estado: { carregou: false, erro: null as unknown, refresh: vi.fn() },
}));

vi.mock('@/hooks/useFollowupSequences', () => ({
  useFollowupSequences: () => ({
    sequences: [],
    loading: false,
    carregou: estado.carregou,
    erro: estado.erro,
    relendo: false,
    refresh: estado.refresh,
    deleteSequence: vi.fn(),
    toggleActive: vi.fn(),
    createSequence: vi.fn(),
    updateSequence: vi.fn(),
  }),
}));
vi.mock('@/components/shared/FeatureHelp', () => ({ FeatureHelp: () => null }));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { SequencesManager } from './SequencesManager';

function abrir() {
  render(
    <MemoryRouter>
      <SequencesManager />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  estado.carregou = false;
  estado.erro = null;
  estado.refresh = vi.fn();
});

describe('SequencesManager: leitura', () => {
  it('falhou: erro com Tentar de novo, sem "Nenhuma sequência criada"', async () => {
    estado.erro = { code: '57014', message: 'canceling statement due to statement timeout' };
    abrir();
    expect(screen.getByText('Não foi possível carregar as sequências.')).toBeInTheDocument();
    expect(screen.queryByText('Nenhuma sequência criada')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(estado.refresh).toHaveBeenCalledOnce();
  });

  it('leitura boa e vazia: o vazio de sempre', () => {
    estado.carregou = true;
    abrir();
    expect(screen.getByText('Nenhuma sequência criada')).toBeInTheDocument();
    expect(screen.queryByTestId('erro-ao-carregar')).toBeNull();
  });
});
