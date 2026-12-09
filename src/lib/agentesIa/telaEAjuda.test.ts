/**
 * A tela Agentes de IA no registro (escondida sem liberação) e a ajuda dela
 * (oculta na página de Ajuda até o piloto, mas completa para o painel lateral).
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_CAPABILITIES, type UserRole } from '@/types/userHierarchy';
import { acessoATela, aQuemPedir, tela, telaNoMenu, type ContextoDeAcesso } from '@/lib/access/telas';
import { FEATURE_HELP, getFeatureHelp, getHelpEntries } from '@/lib/help/featureHelp';
import { podeLerEntrada } from '@/lib/help/acesso';
import { PASSOS } from './passos';

const ctx = (papel: UserRole, liberada?: boolean | null): ContextoDeAcesso => ({
  papel,
  capacidades: DEFAULT_CAPABILITIES[papel],
  moduloLigado: () => true,
  liberada: liberada === undefined ? undefined : liberada === null ? null : () => liberada,
});

const PAPEIS: UserRole[] = ['superadmin', 'gerente', 'gestor', 'atendente'];
const CHAVES = ['page:ai-agents', ...PASSOS.map((p) => p.helpKey)];

describe('tela Agentes de IA no registro', () => {
  const t = tela('ai-agents');

  it('é recurso em piloto, sem módulo e sem capacidade', () => {
    expect(t.liberacao).toBe('agentes_ia');
    expect(t.modulo).toBeNull();
    expect(t.capacidade).toBeNull();
    expect(t.nome).toBe('Agentes de IA');
  });

  it.each(PAPEIS)('%s sem liberação não vê a tela nem o item do menu', (papel) => {
    for (const lib of [undefined, null, false] as const) {
      expect(acessoATela(t, ctx(papel, lib))).toBe('nao_liberada');
      expect(telaNoMenu(t, ctx(papel, lib))).toBe(false);
    }
  });

  it.each(PAPEIS)('%s com liberação vê a tela e o item do menu (o Atendente só lê)', (papel) => {
    expect(acessoATela(t, ctx(papel, true))).toBe('liberado');
    expect(telaNoMenu(t, ctx(papel, true))).toBe(true);
  });

  it('a liberação não muda nenhuma outra tela', () => {
    expect(acessoATela(tela('automation'), ctx('gestor', false))).toBe('liberado');
    expect(acessoATela(tela(''), ctx('atendente', undefined))).toBe('liberado');
  });

  it('a página de Ajuda não oferece a entrada de quem não tem a liberação', () => {
    const entrada = { ...FEATURE_HELP['page:ai-agents']!, key: 'page:ai-agents' };
    expect(podeLerEntrada(entrada, ctx('gestor', false))).toBe(false);
    expect(podeLerEntrada(entrada, ctx('gestor', true))).toBe(true);
  });

  it('a frase de quem não alcança existe (a guarda manda ao Dashboard antes)', () => {
    expect(aQuemPedir('gestor', 'nao_liberada')).toMatch(/ainda não está disponível/);
  });
});

describe('ajuda dos Agentes de IA', () => {
  const TRACO = /[‐‑‒–—―−]|\s-\s/;

  it.each(CHAVES)('%s existe, completa e na área Marketing', (chave) => {
    const e = getFeatureHelp(chave);
    expect(e).not.toBeNull();
    expect(e?.title).toBeTruthy();
    expect(e?.whatItDoes.length).toBeGreaterThan(40);
    expect(e?.howToConfigure.length).toBeGreaterThan(0);
    expect(e?.category).toBe('tela');
    expect(e?.area).toBe('Marketing');
  });

  it('fica oculta na página de Ajuda até o piloto', () => {
    const visiveis = new Set(getHelpEntries().map((e) => e.key));
    for (const chave of CHAVES) {
      expect(getFeatureHelp(chave)?.oculta, chave).toBe(true);
      expect(visiveis.has(chave), chave).toBe(false);
    }
  });

  it('sem travessão nem hífen solto', () => {
    for (const chave of CHAVES) {
      const e = getFeatureHelp(chave)!;
      const texto = [e.title, e.whatItDoes, ...e.howToConfigure, e.example ?? '', ...(e.tips ?? [])].join('\n');
      expect(TRACO.test(texto), chave).toBe(false);
    }
  });

  it('a entrada da tela explica a diferença entre Agente de IA e Atendente', () => {
    expect(getFeatureHelp('page:ai-agents')?.whatItDoes).toMatch(/Atendente/);
  });
});
