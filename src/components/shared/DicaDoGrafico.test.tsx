import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DicaDoGrafico } from './DicaDoGrafico';

/**
 * T12 do checkup 2026-12: o Tooltip padrão do recharts é uma caixa branca com
 * texto escuro, e eixo sem classe sai em cinza fixo. No tema escuro a caixa
 * estourava e os números dos eixos sumiam. Todo gráfico usa DicaDoGrafico e
 * PROPS_DO_EIXO.
 */

const RAIZ = join(__dirname, '..', '..');
// O componente do shadcn (ui/chart.tsx) não é usado por nenhuma tela.
const FORA = new Set(['components/ui/chart.tsx']);

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return arquivos(caminho);
    return /\.tsx$/.test(nome) && !/\.(test|spec)\.tsx$/.test(nome) ? [caminho] : [];
  });
}

const graficos = arquivos(RAIZ)
  .map((caminho) => ({ rel: relative(RAIZ, caminho).replace(/\\/g, '/'), texto: readFileSync(caminho, 'utf8') }))
  .filter((a) => /from ['"]recharts['"]/.test(a.texto) && !FORA.has(a.rel));

/** As tags `<Nome ...>` do arquivo, com os atributos (podem ocupar várias linhas). */
function tags(texto: string, nome: string): string[] {
  const achadas: string[] = [];
  const re = new RegExp(`<${nome}(?![A-Za-z])`, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    // Vai até o ">" que fecha a tag, pulando o que está dentro de { }.
    let fundo = 0;
    let i = m.index + nome.length + 1;
    for (; i < texto.length; i++) {
      const c = texto[i];
      if (c === '{') fundo++;
      else if (c === '}') fundo--;
      else if (c === '>' && fundo === 0) break;
    }
    achadas.push(texto.slice(m.index, i + 1));
  }
  return achadas;
}

describe('DicaDoGrafico', () => {
  it('usa as cores do tema e o número no formato brasileiro', () => {
    render(
      <DicaDoGrafico
        active
        label="12/05"
        payload={[{ name: 'Contatos', value: 1234, color: 'hsl(var(--chart-1))' }]}
      />,
    );
    const caixa = document.querySelector('[data-dica-do-grafico]') as HTMLElement;
    expect(caixa.className).toContain('bg-popover');
    expect(caixa.className).toContain('border-border');
    expect(screen.getByText('12/05')).toBeInTheDocument();
    expect(caixa.textContent).toContain('Contatos: 1.234');
  });

  it('pega a cor da fatia da pizza e aceita outro formato de valor', () => {
    render(
      <DicaDoGrafico
        active
        payload={[{ name: 'Instagram', value: 19, payload: { fill: 'hsl(var(--chart-2))' } }]}
        formatarValor={(v) => `${v} (19%)`}
      />,
    );
    const caixa = document.querySelector('[data-dica-do-grafico]') as HTMLElement;
    expect(caixa.textContent).toContain('Instagram: 19 (19%)');
    expect(caixa.querySelector('span[aria-hidden]')).not.toBeNull();
  });

  it('fechada, não desenha nada', () => {
    const { container } = render(<DicaDoGrafico active={false} payload={[]} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('todo gráfico do sistema', () => {
  it('acha os gráficos (a varredura funciona)', () => {
    expect(graficos.length).toBeGreaterThanOrEqual(5);
  });

  it.each(graficos.map((g) => [g.rel, g.texto] as const))('%s usa DicaDoGrafico no Tooltip', (_rel, texto) => {
    for (const tag of tags(texto, 'Tooltip')) {
      expect(tag).toMatch(/content=\{\s*<DicaDoGrafico/);
    }
  });

  it.each(graficos.map((g) => [g.rel, g.texto] as const))('%s dá a cor do tema aos eixos', (_rel, texto) => {
    for (const tag of [...tags(texto, 'XAxis'), ...tags(texto, 'YAxis')]) {
      if (/\bhide\b/.test(tag)) continue;
      expect(tag).toMatch(/PROPS_DO_EIXO|fill-muted-foreground/);
    }
  });
});
