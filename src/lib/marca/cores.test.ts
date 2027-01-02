import { describe, expect, it } from 'vitest';
import { calcularCoresDaMarca, cssDaMarca } from './cores';
import { contrasteEntre, CONTRASTE_MINIMO, trioHslParaHex } from '@/lib/cores/tintaLegivel';

const hex = (trio: string) => trioHslParaHex(trio) as string;
const FUNDO_CLARO = hex('69 24% 90%');
const FUNDO_ESCURO = hex('60 12% 16%');
const CARTAO_CLARO = '#ffffff';
const CARTAO_ESCURO = hex('55 18% 11%');

// Cores de todo tipo: escuras, claras, saturadas, cinzas, a lima e o lilás do ConvoFlow.
const AMOSTRA = [
  '#1e6fd9', '#f59e0b', '#b8860b', '#22c55e', '#ffe066', '#000000', '#ffffff', '#7f7f7f',
  '#dae27c', '#7777d8', '#e11d48', '#0f766e', '#0d8f8f', '#f97316', '#ff00ff', '#00ffff', '#ffff00', '#808000',
];

describe('cores da marca: a mesma regra de contraste das etiquetas', () => {
  it('toda combinação passa no mínimo (fundo com texto, texto nos dois temas)', () => {
    for (const p of AMOSTRA) {
      for (const s of AMOSTRA) {
        const c = calcularCoresDaMarca(p, s)!;
        for (const pintura of [c.primaria, c.secundaria]) {
          expect(contrasteEntre(pintura.fundo, pintura.textoSobreFundo)!, `${p}/${s} fundo`).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
          for (const f of [FUNDO_CLARO, CARTAO_CLARO]) {
            expect(contrasteEntre(pintura.tintaClara, f)!, `${p}/${s} tinta clara`).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
          }
          for (const f of [FUNDO_ESCURO, CARTAO_ESCURO]) {
            expect(contrasteEntre(pintura.tintaEscura, f)!, `${p}/${s} tinta escura`).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
          }
        }
      }
    }
  });

  it('cor que já passa não é mexida e não gera aviso de fundo', () => {
    const c = calcularCoresDaMarca('#1e3a8a', '#4c1d95')!;
    expect(c.primaria.fundo).toBe('#1e3a8a');
    expect(c.primaria.textoSobreFundo).toBe('#ffffff');
    expect(c.avisos.filter((a) => a.fundo)).toEqual([]);
  });

  it('cor que não passa como fundo é ajustada e vira aviso para o Superadmin', () => {
    // Verde-azulado médio: nem texto escuro nem branco chegam a 4,6:1 sobre ele.
    expect(contrasteEntre('#0d8f8f', '#ffffff')!).toBeLessThan(CONTRASTE_MINIMO);
    expect(contrasteEntre('#0d8f8f', hex('52 50% 9%'))!).toBeLessThan(CONTRASTE_MINIMO);
    const c = calcularCoresDaMarca('#0d8f8f', '#22c55e')!;
    expect(c.primaria.fundo).not.toBe('#0d8f8f');
    const aviso = c.avisos.find((a) => a.cor === 'primaria' && a.fundo);
    expect(aviso).toMatchObject({ escolhida: '#0d8f8f', usada: c.primaria.fundo });
    // O verde não passa como texto no tema claro: aviso de texto, sem mexer no fundo.
    expect(c.avisos.some((a) => a.cor === 'secundaria' && !a.fundo && /tema claro/.test(a.onde))).toBe(true);
  });

  it('código que não é cor não gera nada', () => {
    expect(calcularCoresDaMarca('azul', '#ffffff')).toBeNull();
    expect(calcularCoresDaMarca('#1e6fd9', '')).toBeNull();
  });

  it('o CSS só redefine variáveis, nos três seletores', () => {
    const css = cssDaMarca(calcularCoresDaMarca('#1e6fd9', '#f59e0b')!);
    expect(css).toMatch(/^:root\{--primary:[\d.]+ [\d.]+% [\d.]+%;/);
    expect(css).toContain('\n.dark{');
    expect(css).toContain('\n.superficie-lima{');
    expect(css).not.toMatch(/[<>]|url\(|@import/);
  });
});
