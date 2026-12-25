/**
 * Depoimento de cliente só com autorização guardada (achados C03 e T06 do
 * checkup de dezembro, 2026-12-25).
 *
 * A página inicial mostrava quatro "histórias reais" sem nada que provasse que
 * as pessoas eram clientes, e a seção saiu inteira. Este teste falha se um
 * depoimento voltar, em qualquer tela do site, sem o campo que prova a
 * autorização do cliente.
 *
 * A REGRA PARA VOLTAR COM DEPOIMENTOS:
 * - cada depoimento tem o campo `autorizacao` com o caminho do documento em
 *   que o cliente autorizou o uso, guardado fora do repositório:
 *   `autorizacao: 'ops-privado/autorizacoes/<arquivo>'` (nome do arquivo sem
 *   nome de gente, como `depoimento-01.pdf`);
 * - cada cartão de depoimento na tela leva `data-depoimento` e
 *   `data-autorizacao={depoimento.autorizacao}`;
 * - nome, cargo e empresa de cliente real são dado pessoal: pela regra do
 *   CLAUDE.md ("Dado pessoal real: nunca em arquivo versionado"), decida onde
 *   eles moram antes de escrever o primeiro.
 *
 * Onde a pasta ops-privado/ existe (a máquina do dono), o teste também confere
 * que o arquivo da autorização está lá. Na cópia pública e no CI ela não
 * existe, e essa parte fica de fora.
 */
import React from 'react';
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LandingPage from '@/pages/LandingPage';

const SRC = join(__dirname, '..', '..');
const RAIZ = join(SRC, '..');

/** O que denuncia um depoimento ou uma avaliação de cliente. */
const SINAIS: Array<[RegExp, string]> = [
  [/depoiment/i, '"depoimento"'],
  [/testimonial/i, '"testimonial"'],
  [/o que nossos clientes/i, '"O que nossos clientes..."'],
  [/hist[óo]rias reais/i, '"Histórias reais"'],
  [/clientes (est[ãa]o )?(dizendo|falam)/i, '"clientes estão dizendo"'],
  [/aggregateRating/, 'nota agregada em dados estruturados (aggregateRating)'],
  [/["']@type["']\s*:\s*["']Review["']/, 'avaliação em dados estruturados (Review)'],
];

/** `autorizacao: 'ops-privado/autorizacoes/<arquivo>'` */
const CAMPO_AUTORIZACAO = /\bautorizacao\s*:\s*['"`](ops-privado\/autorizacoes\/[a-z0-9][a-z0-9._-]*)['"`]/g;
const VALOR_AUTORIZACAO = /^ops-privado\/autorizacoes\/[a-z0-9][a-z0-9._-]*$/;

function todoCodigo(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    if (d.isDirectory()) return todoCodigo(p);
    return /\.(ts|tsx|html)$/.test(d.name) && !/\.(test|spec)\./.test(d.name) ? [p] : [];
  });
}

/** Só o código: comentário pode contar a história do que saiu. */
function semComentarios(texto: string): string {
  return texto
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const arquivos = [
  ...todoCodigo(SRC),
  ...[join(RAIZ, 'index.html')].filter((f) => existsSync(f)),
].map((caminho) => ({
  rel: relative(RAIZ, caminho).split('\\').join('/'),
  codigo: semComentarios(readFileSync(caminho, 'utf8')),
}));

const comDepoimento = arquivos
  .map((a) => ({ ...a, sinais: SINAIS.filter(([re]) => re.test(a.codigo)).map(([, nome]) => nome) }))
  .filter((a) => a.sinais.length > 0);

describe('depoimento de cliente só com autorização guardada', () => {
  it('a varredura enxerga o site (sanidade)', () => {
    expect(arquivos.length).toBeGreaterThan(100);
    expect(arquivos.some((a) => a.rel === 'src/pages/LandingPage.tsx')).toBe(true);
  });

  it('todo arquivo com depoimento traz o campo de autorização', () => {
    const semAutorizacao = comDepoimento
      .filter((a) => [...a.codigo.matchAll(CAMPO_AUTORIZACAO)].length === 0)
      .map((a) => `${a.rel} (${a.sinais.join(', ')})`);
    expect(
      semAutorizacao,
      'Depoimento sem autorização do cliente. Cada depoimento precisa de ' +
        "`autorizacao: 'ops-privado/autorizacoes/<arquivo>'` e o cartão de " +
        '`data-depoimento` + `data-autorizacao` (veja o topo deste teste).',
    ).toEqual([]);
  });

  it('na página inicial, todo cartão de depoimento mostra a autorização', () => {
    const { container } = render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    );
    const cartoes = Array.from(container.querySelectorAll<HTMLElement>('[data-depoimento]'));
    for (const cartao of cartoes) {
      expect(cartao.getAttribute('data-autorizacao') ?? '').toMatch(VALOR_AUTORIZACAO);
    }

    // Seção ou texto de depoimento sem nenhum cartão marcado também reprova:
    // é o jeito de a marcação não ser esquecida.
    const texto = container.textContent ?? '';
    const ids = Array.from(container.querySelectorAll('[id]')).map((el) => el.id);
    const pareceDepoimento =
      SINAIS.some(([re]) => re.test(texto)) || ids.some((id) => /testimonial|depoiment/i.test(id));
    if (pareceDepoimento) expect(cartoes.length, 'depoimento na tela sem data-depoimento').toBeGreaterThan(0);
  });

  it.skipIf(!existsSync(join(RAIZ, 'ops-privado')))(
    'cada autorização citada existe em ops-privado/ (só na máquina do dono)',
    () => {
      const faltando = comDepoimento.flatMap((a) =>
        [...a.codigo.matchAll(CAMPO_AUTORIZACAO)]
          .map((m) => m[1] ?? '')
          .filter((caminho) => !existsSync(join(RAIZ, caminho)))
          .map((caminho) => `${a.rel}: ${caminho}`),
      );
      expect(faltando).toEqual([]);
    },
  );
});
