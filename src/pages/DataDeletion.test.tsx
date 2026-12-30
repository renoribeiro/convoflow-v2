/**
 * Páginas legais no celular (checkup 2026-12, pacote final, D1d): a Exclusão de
 * dados tem um título principal (h1), e o texto das três páginas quebra os
 * links longos em vez de empurrar a página para o lado a 320 px. Nenhum texto
 * legal muda: só o elemento do título e a classe do bloco de texto.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DataDeletion from './DataDeletion';
import PrivacyPolicy from './PrivacyPolicy';
import TermsOfService from './TermsOfService';

const abrir = (pagina: JSX.Element) => render(<MemoryRouter>{pagina}</MemoryRouter>);

describe('páginas legais: título e links longos', () => {
  it('Exclusão de dados: um h1 com o título da página', () => {
    abrir(<DataDeletion />);
    const titulos = screen.getAllByRole('heading', { level: 1 });
    expect(titulos).toHaveLength(1);
    expect(titulos[0]).toHaveTextContent('Instruções para Exclusão de Dados');
  });

  it.each([
    ['Exclusão de dados', <DataDeletion key="d" />],
    ['Política de Privacidade', <PrivacyPolicy key="p" />],
    ['Termos de Uso', <TermsOfService key="t" />],
  ])('%s: o bloco do texto quebra palavra longa (break-words)', (_nome, pagina) => {
    const { container } = abrir(pagina);
    const texto = container.querySelector('.prose');
    expect(texto).not.toBeNull();
    expect(texto).toHaveClass('break-words');
  });
});
