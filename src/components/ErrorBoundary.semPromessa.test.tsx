import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ErrorBoundary from './ErrorBoundary';

// Checkup C30: a tela de erro dizia "Nossa equipe foi notificada e está
// trabalhando para resolver o problema", mas nenhum erro é enviado a ninguém
// (o envio está desligado desde 25/12, S11 passo 1).

function Quebra(): never {
  throw new Error('quebrou de propósito');
}

describe('tela de erro inesperado', () => {
  it('não promete que alguém foi avisado e diz o que fazer', () => {
    const silencio = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ErrorBoundary level="critical">
        <Quebra />
      </ErrorBoundary>,
    );
    silencio.mockRestore();
    expect(screen.queryByText(/notificada|equipe já|trabalhando para resolver/i)).toBeNull();
    expect(
      screen.getByText(
        'Encontramos um erro inesperado. Recarregue a página. Se o erro continuar, fale com o suporte do ConvoFlow.',
      ),
    ).toBeInTheDocument();
  });
});
