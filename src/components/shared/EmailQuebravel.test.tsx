import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmailQuebravel, pedacosDoEmail } from './EmailQuebravel';

describe('EmailQuebravel (T34)', () => {
  it('divide depois do @ e antes de cada ponto', () => {
    expect(pedacosDoEmail('pessoa0@exemplo.com.br')).toEqual(['pessoa0@', 'exemplo', '.com', '.br']);
    expect(pedacosDoEmail('.estranho@x')).toEqual(['.estranho@', 'x']);
  });

  it('mostra o e-mail inteiro, com pontos de quebra e sem quebrar no meio da palavra', () => {
    const { container } = render(<EmailQuebravel email="pessoa0@exemplo.com.br" />);
    expect(container.textContent).toBe('pessoa0@exemplo.com.br');
    expect(container.querySelectorAll('wbr')).toHaveLength(3);
    expect(container.innerHTML).not.toContain('break-all');
  });
});

describe('EmailQuebravel sem email', () => {
  it('não quebra a tela quando a pessoa não tem email', () => {
    expect(pedacosDoEmail(null)).toEqual([]);
    expect(pedacosDoEmail(undefined)).toEqual([]);
    expect(pedacosDoEmail('')).toEqual([]);
    const { container } = render(<EmailQuebravel email={null} />);
    expect(container.textContent).toBe('');
  });
});
