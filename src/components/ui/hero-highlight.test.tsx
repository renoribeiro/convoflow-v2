/**
 * Item 3 da lista de decisões da faxina: `let` que virou `const` (mouseX,
 * mouseY, left, top). O brilho segue o mouse do mesmo jeito: a posição da
 * máscara é a do mouse menos o canto da caixa.
 */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { HeroHighlight } from './hero-highlight';

describe('HeroHighlight', () => {
  it('mostra o conteúdo', () => {
    render(<HeroHighlight>Olá</HeroHighlight>);
    expect(screen.getByText('Olá')).toBeInTheDocument();
  });

  it('a máscara do brilho vai para onde o mouse está, relativo à caixa', async () => {
    const { container } = render(<HeroHighlight>Olá</HeroHighlight>);
    const caixa = container.firstElementChild as HTMLDivElement;
    caixa.getBoundingClientRect = () =>
      ({ left: 100, top: 40, right: 600, bottom: 440, width: 500, height: 400, x: 100, y: 40, toJSON: () => ({}) }) as DOMRect;

    fireEvent.mouseMove(caixa, { clientX: 130, clientY: 95 });

    const brilho = caixa.children[1] as HTMLElement;
    await waitFor(() => expect(brilho.style.maskImage).toContain('30px 55px'));
  });
});
