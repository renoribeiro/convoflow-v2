import { afterEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { Logo } from './Logo';
import { definirMarca } from '@/lib/marca/atual';
import { MARCA_PADRAO, type Marca } from '@/lib/marca/padrao';

const BETA: Marca = {
  padrao: false,
  nome: 'Beta Conecta',
  logoClaro: 'https://arquivos.example/marcas/r2/logo-claro.png',
  logoEscuro: 'https://arquivos.example/marcas/r2/logo-escuro.png',
  icone: null,
  corPrimaria: '#b8860b',
  corSecundaria: '#22c55e',
  site: null,
  termos: null,
  suporte: { email: null, whatsapp: null },
};

afterEach(() => act(() => definirMarca(MARCA_PADRAO)));

describe('<Logo />', () => {
  it('marca padrão: os arquivos do ConvoFlow, claro e escuro', () => {
    render(<Logo variante="vertical" className="h-20 w-auto" />);
    const imgs = screen.getAllByRole('img', { name: 'ConvoFlow' });
    expect(imgs).toHaveLength(2);
    expect(imgs[0]?.getAttribute('class')).toContain('dark:hidden');
    expect(imgs[1]?.getAttribute('class')).toContain('dark:block');
  });

  it('marca da Revenda: o logo dela, com o nome dela', () => {
    act(() => definirMarca(BETA));
    render(<Logo variante="horizontal" className="h-7 w-auto" />);
    const imgs = screen.getAllByRole('img', { name: 'Beta Conecta' });
    expect(imgs.map((i) => i.getAttribute('src'))).toEqual([BETA.logoClaro, BETA.logoEscuro]);
    expect(screen.queryByRole('img', { name: 'ConvoFlow' })).toBeNull();
  });

  it('Revenda sem ícone: a inicial do nome no menu recolhido', () => {
    act(() => definirMarca(BETA));
    render(<Logo variante="icone" className="h-7 w-7" />);
    expect(screen.getByRole('img', { name: 'Beta Conecta' }).textContent).toBe('B');
  });

  it('página de vendas e cadastro: sempre ConvoFlow, em qualquer domínio', () => {
    act(() => definirMarca(BETA));
    render(<Logo variante="horizontal" sempreConvoFlow />);
    expect(screen.getAllByRole('img', { name: 'ConvoFlow' })).toHaveLength(2);
  });

  it('a marca chega depois do primeiro desenho: o logo troca sozinho', () => {
    render(<Logo variante="vertical" />);
    expect(screen.getAllByRole('img', { name: 'ConvoFlow' })).toHaveLength(2);
    act(() => definirMarca(BETA));
    expect(screen.getAllByRole('img', { name: 'Beta Conecta' })).toHaveLength(2);
  });
});
