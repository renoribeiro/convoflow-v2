/**
 * A chamada final da página de vendas (checkup 2026-12, frente A2).
 *
 * O botão era "Falar com Especialista" e só abria o programa de email: quem
 * não tem um configurado ficava sem o endereço. Agora o botão diz "Falar com
 * a gente" e o endereço aparece escrito na tela.
 */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CTASection } from './CTASection';

describe('CTASection', () => {
  it('"Falar com a gente" abre o email de contato', () => {
    render(<MemoryRouter><CTASection /></MemoryRouter>);
    const link = screen.getByRole('link', { name: /Falar com a gente/ });
    expect(link).toHaveAttribute('href', expect.stringMatching(/^mailto:contato@convoflow\.com\.br/));
    expect(screen.queryByText(/Especialista/)).not.toBeInTheDocument();
  });

  it('mostra o endereço escrito, para quem não tem programa de email', () => {
    render(<MemoryRouter><CTASection /></MemoryRouter>);
    expect(screen.getByText('Ou escreva para contato@convoflow.com.br')).toBeInTheDocument();
  });
});
