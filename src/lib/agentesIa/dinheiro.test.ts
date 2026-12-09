import { describe, expect, it } from 'vitest';
import { centavosDe, cotacaoDe, textoDosCentavos, ultimosMeses } from './dinheiro';

describe('dinheiro no Admin › Ajustes de IA', () => {
  it.each([
    ['50', 5000],
    ['49,9', 4990],
    ['R$ 1.234,50', 123450],
    ['12.50', 1250],
    ['1.250', 125000],
  ])('%s vira %s centavos', (texto, centavos) => expect(centavosDe(texto)).toBe(centavos));

  it('vazio é "ainda não decidido"; zero, letra e valor absurdo não valem', () => {
    expect(centavosDe('  ')).toBeNull();
    for (const t of ['0', '0,00', 'abc', '-5', '1,234', '999999999']) expect(centavosDe(t), t).toBeUndefined();
  });

  it('volta para o campo do jeito que a pessoa digita', () => {
    expect(textoDosCentavos(123450)).toBe('1234,50');
    expect(textoDosCentavos(null)).toBe('');
    expect(centavosDe(textoDosCentavos(4990))).toBe(4990);
  });

  it('cotação entre 1 e 50', () => {
    expect(cotacaoDe('6,05')).toBe(6.05);
    for (const t of ['', '0', '51', 'x']) expect(cotacaoDe(t), t).toBeNull();
  });

  it('os meses no calendário de Brasília, passando pelo ano', () => {
    // 1h da manhã de 1º de janeiro em UTC ainda é dezembro em Brasília.
    const m = ultimosMeses(new Date('2027-01-01T01:00:00Z'), 2);
    expect(m.map((x) => x.valor)).toEqual(['2026-12-01', '2026-11-01']);
    expect(m[0]?.rotulo).toBe('dezembro de 2026');
  });
});
