import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { PageHeader } from './PageHeader';
import { badgeVariants } from '@/components/ui/badge';

describe('PageHeader, trilha do topo (T29)', () => {
  it('a lista da trilha só tem itens de lista, e a seta não fica grudada na palavra', () => {
    const { container } = render(
      <MemoryRouter>
        <TooltipProvider>
          <PageHeader
            title="Contatos"
            breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Contatos' }]}
          />
        </TooltipProvider>
      </MemoryRouter>,
    );
    const lista = container.querySelector('nav ol');
    expect(lista).not.toBeNull();
    // Antes cada passo vinha num <div> sem espaço entre a palavra e a seta.
    expect(lista!.querySelectorAll(':scope > :not(li)')).toHaveLength(0);
    expect(lista!.querySelectorAll(':scope > li')).toHaveLength(3);
  });
});

describe('Selo (T27)', () => {
  it('não estica dentro de uma coluna flex', () => {
    expect(badgeVariants().split(' ')).toContain('w-fit');
  });
});
