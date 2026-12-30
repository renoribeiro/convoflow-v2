/**
 * A Meta cobra pelas MENSAGENS, não por conversa (checkup 2026-12, frente A).
 *
 * Desde julho de 2025 a Meta cobra cada mensagem de template, pelas regras e
 * pelos preços dela. Os Termos de 29/12/2026 (cláusula 4.7) já dizem isso. A
 * landing, a ajuda e os tutoriais diziam "a Meta cobra as conversas": este
 * teste varre os textos que a pessoa lê e falha se a frase antiga voltar.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ARQUIVOS = [
  'src/components/landing/PricingSection.tsx',
  'src/components/landing/FAQSection.tsx',
  'src/lib/help/featureHelp.ts',
  'src/lib/help/tutorials.ts',
];

const FRASE_ANTIGA = /cobra(m)? (as )?conversas|pelas conversas|paga as conversas|conversas .{0,30}cobradas/;

describe('cobrança da Meta nos textos que a pessoa lê', () => {
  for (const arquivo of ARQUIVOS) {
    it(`${arquivo} não diz que a Meta cobra por conversa`, () => {
      const texto = readFileSync(resolve(process.cwd(), arquivo), 'utf8');
      const linhas = texto
        .split('\n')
        .map((l, i) => [i + 1, l] as const)
        .filter(([, l]) => FRASE_ANTIGA.test(l))
        .map(([n]) => `${arquivo}:${n}`);
      expect(linhas).toEqual([]);
    });
  }

  it('a landing diz que a Meta cobra as mensagens, pelas regras e preços dela', () => {
    const preco = readFileSync(resolve(process.cwd(), 'src/components/landing/PricingSection.tsx'), 'utf8');
    const faq = readFileSync(resolve(process.cwd(), 'src/components/landing/FAQSection.tsx'), 'utf8');
    expect(preco).toContain('a Meta cobra as mensagens direto de você, pelas regras e pelos preços dela');
    expect(faq).toContain('cobrança da própria Meta pelas mensagens nos números da API oficial, pelas regras e pelos preços dela');
  });
});
