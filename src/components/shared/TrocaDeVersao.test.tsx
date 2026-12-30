/**
 * TrocaDeVersao: avisa a cada mudança de TELA (caminho), não na primeira
 * renderização nem quando só a busca muda (?conversa=...), para não recarregar
 * no meio do que a pessoa faz na mesma tela.
 */
import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { act, render } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';

const { trocar } = vi.hoisted(() => ({ trocar: vi.fn() }));
vi.mock('@/lib/pwa/atualizacao', () => ({ trocarDeVersaoNaMudancaDeTela: trocar }));

import { TrocaDeVersao } from './TrocaDeVersao';

let ir: ReturnType<typeof useNavigate> | null = null;
function Navegador() {
  ir = useNavigate();
  return null;
}

beforeEach(() => trocar.mockReset());

describe('TrocaDeVersao', () => {
  it('não chama ao abrir; chama ao mudar de tela; não chama quando só a busca muda', async () => {
    render(
      <MemoryRouter initialEntries={['/dashboard/conversations']}>
        <TrocaDeVersao />
        <Navegador />
      </MemoryRouter>,
    );
    expect(trocar).not.toHaveBeenCalled();
    await act(async () => ir!('/dashboard/conversations?conversa=1'));
    expect(trocar).not.toHaveBeenCalled();
    await act(async () => ir!('/dashboard/contacts'));
    expect(trocar).toHaveBeenCalledTimes(1);
  });
});
