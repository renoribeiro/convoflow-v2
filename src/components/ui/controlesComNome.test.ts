import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * T14 do checkup 2026-12: botão só com ícone e chave liga/desliga sem nome.
 * O leitor de tela lia "botão" ou "alternar" e nada mais; a pessoa não sabia
 * se ia ver, editar ou excluir. Todo `<Button>` cujo conteúdo é só um ícone
 * leva `aria-label` (ou `title`), e todo `<Switch>` leva `aria-label`, `id`
 * (ligado a um Label) ou `aria-labelledby`.
 */

const RAIZ = join(__dirname, '..', '..');

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.tsx$/.test(nome) && !/\.(test|spec)\.tsx$/.test(nome) ? [caminho] : [];
  });
}

const fontes = arquivos(RAIZ).map((caminho) => ({
  rel: relative(RAIZ, caminho).replace(/\\/g, '/'),
  texto: readFileSync(caminho, 'utf8').replace(/\r\n/g, '\n'),
}));

/** Fim da tag de abertura que começa em `inicio`, pulando o que está dentro de { }. */
function fimDaTag(texto: string, inicio: number): number {
  let fundo = 0;
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i];
    if (c === '{') fundo++;
    else if (c === '}') fundo--;
    else if (c === '>' && fundo === 0) return i;
  }
  return texto.length - 1;
}

const linha = (texto: string, pos: number) => texto.slice(0, pos).split('\n').length;

function botoesSoComIcone(): string[] {
  const achados: string[] = [];
  for (const { rel, texto } of fontes) {
    const re = /<Button\b/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(texto))) {
      const fim = fimDaTag(texto, m.index + 7);
      const abertura = texto.slice(m.index, fim + 1);
      if (abertura.endsWith('/>')) continue;
      const fecha = texto.indexOf('</Button>', fim);
      if (fecha < 0) continue;
      const corpo = texto.slice(fim + 1, fecha).trim();
      const soIcone = /^<[A-Z][A-Za-z0-9]*\b[^<>]*\/>$/.test(corpo);
      if (soIcone && !/aria-label|title=|asChild/.test(abertura)) achados.push(`${rel}:${linha(texto, m.index)}`);
    }
  }
  return achados;
}

function chavesSemNome(): string[] {
  const achados: string[] = [];
  for (const { rel, texto } of fontes) {
    if (rel === 'components/ui/switch.tsx') continue;
    const re = /<Switch\b/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(texto))) {
      const tag = texto.slice(m.index, fimDaTag(texto, m.index + 7) + 1);
      if (!/aria-label|\bid=|aria-labelledby|\{\.\.\./.test(tag)) achados.push(`${rel}:${linha(texto, m.index)}`);
    }
  }
  return achados;
}

describe('controles com nome para o leitor de tela', () => {
  it('a varredura acha os arquivos', () => {
    expect(fontes.length).toBeGreaterThan(300);
  });

  it('nenhum botão só com ícone fica sem aria-label', () => {
    expect(botoesSoComIcone()).toEqual([]);
  });

  it('nenhuma chave liga/desliga fica sem nome', () => {
    expect(chavesSemNome()).toEqual([]);
  });
});
