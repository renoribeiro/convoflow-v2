import { describe, expect, it, vi } from 'vitest';
import type { Active, Over } from '@dnd-kit/core';
import { anunciosDoFunil, coordenadasDoFunil, INSTRUCOES_DO_FUNIL } from './acessibilidade';

const A = 'aaaaaaaa-0000-4000-8000-0000000000a1';
const B = 'aaaaaaaa-0000-4000-8000-0000000000b1';
const C = 'aaaaaaaa-0000-4000-8000-0000000000c1';
const ANA = 'aaaaaaaa-0000-4000-8000-000000000101';
const BETO = 'aaaaaaaa-0000-4000-8000-000000000102';

const ETAPAS = [
  { id: A, name: 'Novo contato', leads: [{ id: ANA, name: 'Ana Teste' }] },
  { id: B, name: 'Proposta', leads: [{ id: BETO, name: 'Beto Teste' }] },
  { id: C, name: 'Fechado', leads: [] },
];

const ativo = (id: string) => ({ id }) as unknown as Active;
const sobre = (id: string | null) => (id ? ({ id } as unknown as Over) : null);

describe('o que o leitor de tela fala no Funil', () => {
  const anuncios = anunciosDoFunil(() => ETAPAS);
  const todas = () => [
    anuncios.onDragStart({ active: ativo(ANA) }),
    anuncios.onDragOver({ active: ativo(ANA), over: sobre(C) }),
    anuncios.onDragOver({ active: ativo(ANA), over: sobre(BETO) }),
    anuncios.onDragEnd({ active: ativo(ANA), over: sobre(C) }),
    anuncios.onDragEnd({ active: ativo(ANA), over: sobre(null) }),
    anuncios.onDragCancel({ active: ativo(ANA), over: null }),
    INSTRUCOES_DO_FUNIL.draggable,
  ];

  it('fala o nome do contato e da etapa', () => {
    expect(anuncios.onDragStart({ active: ativo(ANA) })).toContain('Ana Teste');
    expect(anuncios.onDragStart({ active: ativo(ANA) })).toContain('Novo contato');
    expect(anuncios.onDragOver({ active: ativo(ANA), over: sobre(BETO) })).toBe('Ana Teste sobre a etapa Proposta.');
    expect(anuncios.onDragEnd({ active: ativo(ANA), over: sobre(C) })).toBe('Ana Teste movido para a etapa Fechado.');
    expect(anuncios.onDragEnd({ active: ativo(ANA), over: sobre(A) })).toBe('Ana Teste continua na etapa Novo contato.');
  });

  it('nunca lê um código interno nem fala inglês', () => {
    for (const frase of todas()) {
      expect(frase).toBeTruthy();
      expect(frase).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}/i);
      expect(frase).not.toMatch(/\b(picked|dropped|draggable|sortable|over|item)\b/i);
    }
  });
});

describe('setas do teclado no Funil', () => {
  // Três colunas de 320 px com 24 px entre elas; o cartão pego está na primeira.
  const rects = new Map([
    [A, { left: 0, top: 100, width: 320, height: 600, right: 320, bottom: 700 }],
    [B, { left: 344, top: 100, width: 320, height: 600, right: 664, bottom: 700 }],
    [C, { left: 688, top: 100, width: 320, height: 600, right: 1008, bottom: 700 }],
  ]);
  const contexto = (left: number) => ({
    context: {
      collisionRect: { left, top: 180, width: 300, height: 100, right: left + 300, bottom: 280 },
      droppableRects: rects,
    },
    active: ANA,
    currentCoordinates: { x: left, y: 180 },
  });
  const tecla = (code: string) => ({ code, preventDefault: vi.fn() }) as unknown as KeyboardEvent;
  const getter = coordenadasDoFunil(() => [A, B, C]);
  const chamar = (code: string, left: number) =>
    getter(tecla(code), contexto(left) as unknown as Parameters<typeof getter>[1]);

  it('seta para a direita: a coluna seguinte inteira', () => {
    const r = chamar('ArrowRight', 10);
    expect(r).toBeTruthy();
    expect(r!.x).toBeGreaterThanOrEqual(344);
    expect(r!.x + 300).toBeLessThanOrEqual(664);
  });
  it('seta para a esquerda: a anterior', () => {
    const r = chamar('ArrowLeft', 354);
    expect(r!.x).toBeLessThan(320);
  });
  it('na última coluna, para a direita não sai do quadro', () => {
    expect(chamar('ArrowRight', 698)).toBeUndefined();
  });
  it('para cima e para baixo não rolam a página', () => {
    const e = tecla('ArrowDown');
    expect(getter(e, contexto(10) as unknown as Parameters<typeof getter>[1])).toBeUndefined();
    expect(e.preventDefault).toHaveBeenCalled();
  });
});
