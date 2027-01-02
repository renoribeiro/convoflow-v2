import { beforeEach, describe, expect, it, vi } from 'vitest';

const chamadas = vi.hoisted(() => [] as unknown[][]);
vi.mock('sonner', () => {
  const toast = Object.assign(() => undefined, {
    success: (...a: unknown[]) => chamadas.push(a),
    error: (...a: unknown[]) => chamadas.push(a),
    info: (...a: unknown[]) => chamadas.push(a),
  });
  return { toast };
});

import { toast } from 'sonner';
import { definirMarca } from './atual';
import { avisosComAMarca } from './avisos';
import { MARCA_PADRAO } from './padrao';

const ALFA = { ...MARCA_PADRAO, padrao: false, nome: 'Alfa Atende', suporte: { email: null, whatsapp: null } };

describe('avisos no canto da tela com a marca', () => {
  beforeEach(() => {
    chamadas.length = 0;
  });

  it('a frase do servidor sai com o nome da Revenda, no título e na descrição; embrulhar duas vezes não muda nada', () => {
    definirMarca(ALFA);
    avisosComAMarca();
    avisosComAMarca();
    toast.error('Fale com o suporte do ConvoFlow.', { description: 'O ConvoFlow não respondeu.', duration: 9 });
    toast.success('Salvo.');
    expect(chamadas).toEqual([
      ['Fale com o suporte do Alfa Atende.', { description: 'O Alfa Atende não respondeu.', duration: 9 }],
      ['Salvo.', undefined],
    ]);
    definirMarca(MARCA_PADRAO);
  });

  it('com a marca padrão a frase fica igual', () => {
    definirMarca(MARCA_PADRAO);
    toast.error('Fale com o suporte do ConvoFlow.');
    expect(chamadas[0]?.[0]).toBe('Fale com o suporte do ConvoFlow.');
  });
});
