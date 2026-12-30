/**
 * Tela de login depois de um "Sair" sem internet (checkup, frente C2): diz o
 * que aconteceu e o que fazer quando a internet voltar.
 */
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ login: vi.fn(), session: null, segundoPasso: { pendente: false, celulares: [] } }),
}));
vi.mock('@/components/maintenance/MaintenanceLoginNotice', () => ({ MaintenanceLoginNotice: () => null }));

import { Auth } from './Auth';
import { AVISO_SAIDA_SEM_REDE } from '@/lib/auth/sairDesteNavegador';

const abrir = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Auth />
    </MemoryRouter>,
  );

describe('Auth → aviso do Sair sem internet', () => {
  it('com ?saida=sem-rede mostra o aviso', () => {
    abrir('/auth?saida=sem-rede');
    expect(screen.getByRole('status')).toHaveTextContent(AVISO_SAIDA_SEM_REDE);
  });

  it('o aviso é verdadeiro e simples: este navegador saiu, os outros aparelhos não', () => {
    expect(AVISO_SAIDA_SEM_REDE).toContain('Você saiu deste navegador.');
    expect(AVISO_SAIDA_SEM_REDE).toContain('outros aparelhos');
    expect(AVISO_SAIDA_SEM_REDE).not.toMatch(/[-–—]/);
  });

  it('sem o parâmetro, não mostra nada', () => {
    abrir('/auth');
    expect(screen.queryByText(/Você saiu deste navegador/)).toBeNull();
  });
});
