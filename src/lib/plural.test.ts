import { describe, expect, it } from 'vitest';
import { plural } from './plural';

describe('plural', () => {
  it('singular só para 1, número no formato brasileiro', () => {
    expect(plural(0, 'passo', 'passos')).toBe('0 passos');
    expect(plural(1, 'passo', 'passos')).toBe('1 passo');
    expect(plural(1234, 'fatura paga', 'faturas pagas')).toBe('1.234 faturas pagas');
  });
});
