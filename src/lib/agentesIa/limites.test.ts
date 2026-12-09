import { describe, expect, it } from 'vitest';
import {
  LETRAS_POR_PAGINA,
  LIMITE_DE_LETRAS,
  PAGINAS_POR_AGENTE,
  cabeNoAgente,
  letrasDoItem,
  paginasDe,
  usoDoConhecimento,
} from './limites';

describe('limite do que o Agente de IA sabe', () => {
  it('30 páginas de 3.000 letras: 90.000 letras', () => {
    expect(PAGINAS_POR_AGENTE).toBe(30);
    expect(LETRAS_POR_PAGINA).toBe(3000);
    expect(LIMITE_DE_LETRAS).toBe(90000);
  });

  it('páginas arredondam para cima, e nada é zero', () => {
    expect(paginasDe(0)).toBe(0);
    expect(paginasDe(-5)).toBe(0);
    expect(paginasDe(Number.NaN)).toBe(0);
    expect(paginasDe(1)).toBe(1);
    expect(paginasDe(3000)).toBe(1);
    expect(paginasDe(3001)).toBe(2);
    expect(paginasDe(90000)).toBe(30);
  });

  it('letras do item contam a pergunta e a resposta, como o banco', () => {
    expect(letrasDoItem({ titulo: 'Entrega?', conteudo: 'Sim.' })).toBe(12);
    expect(letrasDoItem({ titulo: null, conteudo: 'Olá mundo' })).toBe(9);
  });

  it('o contador da tela', () => {
    expect(usoDoConhecimento(0)).toMatchObject({ paginasUsadas: 0, paginasLivres: 30, porcentagem: 0, cheio: false, texto: '0 de 30 páginas usadas' });
    expect(usoDoConhecimento(36_000)).toMatchObject({ paginasUsadas: 12, paginasLivres: 18, porcentagem: 40, texto: '12 de 30 páginas usadas' });
    expect(usoDoConhecimento(90_000)).toMatchObject({ paginasUsadas: 30, paginasLivres: 0, porcentagem: 100, cheio: true });
    // Nunca passa de 30 nem de 100%, mesmo com dado estranho.
    expect(usoDoConhecimento(200_000)).toMatchObject({ paginasUsadas: 30, porcentagem: 100, cheio: true });
  });

  it('cabe: até o limite exato passa; uma letra a mais não', () => {
    expect(cabeNoAgente(0, LIMITE_DE_LETRAS)).toEqual({ cabe: true });
    expect(cabeNoAgente(LIMITE_DE_LETRAS - 10, 10)).toEqual({ cabe: true });
    expect(cabeNoAgente(LIMITE_DE_LETRAS - 10, 11).cabe).toBe(false);
  });

  it('não cabe: a frase diz o tamanho e o que sobra, sem hífen', () => {
    const r = cabeNoAgente(27 * 3000, 4 * 3000 + 1);
    expect(r).toEqual({
      cabe: false,
      mensagem: 'Isto tem cerca de 5 páginas de texto e não cabe: são 30 páginas por agente. Sobram 3 páginas. Apague algo que não serve mais ou resuma o texto.',
    });
    const cheio = cabeNoAgente(LIMITE_DE_LETRAS, 1);
    expect(cheio.cabe === false && cheio.mensagem).toContain('cerca de 1 página de texto');
    expect(cheio.cabe === false && cheio.mensagem).toContain('O agente já está cheio.');
    const uma = cabeNoAgente(29 * 3000, 3001);
    expect(uma.cabe === false && uma.mensagem).toContain('Sobra 1 página.');
    expect(r.cabe === false && r.mensagem).not.toMatch(/[-‐‑‒–—―]/);
  });
});
