import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { definirMarca } from '@/lib/marca/atual';
import { MARCA_PADRAO, type Marca } from '@/lib/marca/padrao';
import { TermosDaMarca } from './TermosDaMarca';

const ALFA: Marca = { ...MARCA_PADRAO, padrao: false, nome: 'Alfa Atende', termos: 'https://www.alfa.example/termos' };
afterEach(() => { cleanup(); definirMarca(MARCA_PADRAO); });

describe('Termos da Revenda no login da marca', () => {
  it('no domínio da marca, o link é o dela', () => {
    definirMarca(ALFA);
    render(<TermosDaMarca inicio="Ao continuar" />);
    const link = screen.getByRole('link', { name: 'Termos de Uso de Alfa Atende' });
    expect(link).toHaveAttribute('href', 'https://www.alfa.example/termos');
    expect(document.body.textContent).not.toMatch(/ConvoFlow/);
  });
  it('no domínio do ConvoFlow e sem endereço, não aparece', () => {
    const { container } = render(<TermosDaMarca inicio="Ao continuar" />);
    expect(container).toBeEmptyDOMElement();
    definirMarca({ ...ALFA, termos: null });
    expect(container).toBeEmptyDOMElement();
  });
});
