import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { Progress } from './progress';
import { ScrollArea } from './scroll-area';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';

/**
 * T39 do checkup 2026-12, nos componentes compartilhados:
 * - barra de progresso sem nome era lida só como "barra de progresso";
 * - área que rola sem nada focável dentro não entrava no Tab;
 * - janela sem descrição apontava aria-describedby para um id inexistente.
 */

describe('Progress', () => {
  it('tem nome mesmo quando a tela esquece', () => {
    render(<Progress value={40} />);
    expect(screen.getByRole('progressbar', { name: 'Progresso' })).toBeInTheDocument();
  });

  it('o nome dado pela tela vence', () => {
    render(<Progress value={40} aria-label="Taxa de sucesso" />);
    expect(screen.getByRole('progressbar', { name: 'Taxa de sucesso' })).toBeInTheDocument();
  });
});

describe('ScrollArea', () => {
  // jsdom não tem layout: finge que o conteúdo é mais alto que a área.
  const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollHeight');
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', { configurable: true, get: () => 500 });
  });
  afterEach(() => {
    if (original) Object.defineProperty(HTMLElement.prototype, 'scrollHeight', original);
  });

  const viewport = (container: HTMLElement) =>
    container.querySelector('[data-radix-scroll-area-viewport]') as HTMLElement;

  it('rola e só tem texto: a área entra no Tab', async () => {
    const { container } = render(
      <ScrollArea className="h-20">
        <p>Atividade 1</p>
        <p>Atividade 2</p>
      </ScrollArea>,
    );
    await waitFor(() => expect(viewport(container).getAttribute('tabindex')).toBe('0'));
  });

  it('rola e tem botões: os botões levam o foco, a área fica fora do Tab', async () => {
    const { container } = render(
      <ScrollArea className="h-20">
        <button type="button">Abrir</button>
      </ScrollArea>,
    );
    await waitFor(() => expect(viewport(container).hasAttribute('tabindex')).toBe(false));
  });
});

describe('Dialog', () => {
  it('sem descrição, não aponta aria-describedby para o vazio', async () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Nova etapa</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    const janela = await screen.findByRole('dialog');
    expect(janela.hasAttribute('aria-describedby')).toBe(false);
  });

  it('com descrição, a liga à janela', async () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Nova etapa</DialogTitle>
          <DialogDescription>Dê um nome e uma cor.</DialogDescription>
        </DialogContent>
      </Dialog>,
    );
    const janela = await screen.findByRole('dialog');
    expect(janela).toHaveAccessibleDescription('Dê um nome e uma cor.');
  });
});
