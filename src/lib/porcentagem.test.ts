import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { formatarPorcentagem } from './utils';

/** T35: porcentagem na tela sai com vírgula ("75,0%"), nunca "75.0%". */
describe('formatarPorcentagem', () => {
  it('usa vírgula e uma casa', () => {
    expect(formatarPorcentagem(75)).toBe('75,0%');
    expect(formatarPorcentagem(12.345)).toBe('12,3%');
    expect(formatarPorcentagem(Number.NaN)).toBe('0,0%');
  });
});

const arquivos = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return arquivos(p);
    return /\.tsx$/.test(n) && !/\.test\.tsx$/.test(n) ? [p] : [];
  });

describe('nenhuma tela escreve porcentagem com ponto', () => {
  it('não sobra toFixed(...) seguido de % no texto', () => {
    const ruins = arquivos(join(process.cwd(), 'src')).flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .map((linha, i) => ({ linha, i }))
        // A largura de barra em style={{ width: `...%` }} é CSS, não texto.
        .filter(({ linha }) => /toFixed\([1-9]\)[^\n]{0,12}%/.test(linha) && !/width|style=/.test(linha))
        .map(({ i }) => `${f.replace(process.cwd(), '')}:${i + 1}`),
    );
    expect(ruins).toEqual([]);
  });
});

describe('plural de verdade (T36)', () => {
  it('nenhum texto de tela usa "palavra(s)"', () => {
    const ruins = arquivos(join(process.cwd(), 'src')).flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .map((linha, i) => ({ linha, i }))
        .filter(({ linha }) => !/^\s*(\/\/|\*|\/\*)/.test(linha))
        .filter(({ linha }) => /\s[a-zà-ú]+\((s|es)\)/.test(linha))
        .map(({ i, linha }) => `${f.replace(process.cwd(), '')}:${i + 1} ${linha.trim().slice(0, 80)}`),
    );
    expect(ruins).toEqual([]);
  });
});

describe('mesmo nome em toda tela (T37)', () => {
  const texto = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
  it('"passo a passo" sem hífen, "Limites de uso", "bloco" no construtor', () => {
    for (const f of ['src/lib/help/featureHelp.ts', 'src/lib/help/tutorials.ts', 'src/pages/Help.tsx', 'src/components/landing/FAQSection.tsx']) {
      expect(texto(f)).not.toContain('passo-a-passo');
    }
    expect(texto('src/pages/dashboard/admin/UsageLimitsPage.tsx')).not.toContain('Limites de Uso');
    expect(texto('src/components/chatbots/flow/nodes/BaseNode.tsx')).not.toContain('Remover nó');
    expect(texto('src/components/chatbots/flow/panels/ConditionPanel.tsx')).not.toContain('próximo nó');
  });

  it('"Desconectado" tem a cor do cartão de resumo (vermelho), não lilás', () => {
    const tela = texto('src/pages/WhatsAppNumbers.tsx');
    expect(tela).not.toMatch(/variant=\{isWhatsAppConnectedStatus\(instance\.status\) \? 'default' : 'secondary'\}/);
    expect(texto('src/components/whatsapp/ViewInstanceModal.tsx')).not.toContain("'secondary'}>{conectado");
  });
});
