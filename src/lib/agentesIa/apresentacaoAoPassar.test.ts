/**
 * C40 (checkup de 2026-12, 2026-12-27):
 *   1. Na primeira mensagem o agente se apresenta, também quando passa direto
 *      para a equipe (Termos 8.4(d)).
 *   2. Com a Loja fechada, a mensagem padrão não diz "só um instante" logo antes
 *      de "Nossa equipe volta amanhã".
 * E os textos da tela e da ajuda dizem o que o sistema faz. Sem IA.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { mensagemAoPassar, type ContextoDoAgente } from '../../../supabase/functions/_shared/ia/motor.ts';
import { MENSAGEM_AO_PASSAR_FECHADO, MENSAGEM_AO_SEGURAR, mensagemDePassagem } from './regrasDeSeguranca';
import { MENSAGEM_PADRAO_AO_PASSAR, MODOS_DO_HORARIO, OPCOES_DE_CONTATOS } from './passos';
import { FEATURE_HELP } from '@/lib/help/featureHelp';

const RAIZ = path.resolve(__dirname, '../../..');
const ler = (p: string) => fs.readFileSync(path.join(RAIZ, p), 'utf8');

// Quarta-feira, 23h em Brasília: a Loja (seg a sex, 9h às 18h) está fechada.
const FECHADA = new Date('2026-12-31T02:00:00Z');
const ABERTA = new Date('2026-12-30T15:00:00Z');
const DIA_UTIL = { start: '09:00', end: '18:00' };
const GRADE = { timezone: 'America/Sao_Paulo', schedule: { '1': DIA_UTIL, '2': DIA_UTIL, '3': DIA_UTIL, '4': DIA_UTIL, '5': DIA_UTIL } };

const contexto = (respostas: number, mensagem: unknown = MENSAGEM_PADRAO_AO_PASSAR, horario: unknown = null) =>
  ({
    agente: { id: 'ag', nome: 'Bia', funcao: 'atendimento', tom: 'amigavel', ligado: true, horario: null, passagem: { mensagem }, contatos: 'todos', modo_sugestao: false, site: null },
    loja: { nome: 'Centro', business_hours: horario },
    respostas,
  }) as unknown as ContextoDoAgente;

describe('a mensagem ao passar', () => {
  it('a mensagem padrão da tela é a mesma do servidor', () => {
    expect(MENSAGEM_PADRAO_AO_PASSAR).toBe(MENSAGEM_AO_SEGURAR);
  });

  it('primeira mensagem passando direto: se apresenta antes', () => {
    expect(mensagemAoPassar(contexto(0), ABERTA)).toBe(`Oi! Aqui é Bia, assistente virtual da Loja Centro.\n\n${MENSAGEM_AO_SEGURAR}`);
  });

  it('já respondeu antes: não se apresenta de novo', () => {
    expect(mensagemAoPassar(contexto(2), ABERTA)).toBe(MENSAGEM_AO_SEGURAR);
  });

  it('mensagem da Loja que já se apresenta não ganha outra apresentação', () => {
    const propria = 'Sou a Bia, assistente virtual. Vou chamar alguém.';
    expect(mensagemAoPassar(contexto(0, propria), ABERTA)).toBe(propria);
  });

  it('Loja fechada, mensagem padrão: sem "só um instante" antes de quando a equipe volta', () => {
    const t = mensagemDePassagem(MENSAGEM_PADRAO_AO_PASSAR, 'Nossa equipe volta amanhã, às 9:00.');
    expect(t).toBe(`${MENSAGEM_AO_PASSAR_FECHADO}\n\nNossa equipe volta amanhã, às 9:00.`);
    expect(t).not.toContain('só um instante');
    expect(mensagemAoPassar(contexto(3, MENSAGEM_PADRAO_AO_PASSAR, GRADE), FECHADA)).toMatch(/^Vou chamar uma pessoa da equipe\.\n\nNossa equipe volta/);
  });

  it('Loja fechada, mensagem da própria Loja: fica como ela escreveu', () => {
    expect(mensagemDePassagem('Já já alguém te responde!', 'Nossa equipe volta amanhã, às 9:00.')).toBe('Já já alguém te responde!\n\nNossa equipe volta amanhã, às 9:00.');
  });

  it('mensagem vazia ou curta demais vale a padrão', () => {
    expect(mensagemDePassagem('  ', null)).toBe(MENSAGEM_AO_SEGURAR);
    expect(mensagemDePassagem('oi', null)).toBe(MENSAGEM_AO_SEGURAR);
    expect(mensagemDePassagem(undefined, null)).toBe(MENSAGEM_AO_SEGURAR);
  });
});

describe('os textos dizem o que o sistema faz (C40)', () => {
  const ajuda = (chave: string) => JSON.stringify(FEATURE_HELP[chave]);

  it('1. apresentação: na primeira resposta, não "sempre"', () => {
    expect(ajuda('page:ai-agents-quem')).toContain('Na primeira resposta da conversa ele diz que é o assistente virtual da Loja');
    expect(ajuda('page:ai-agents-quem')).not.toContain('sempre diz');
    expect(ler('src/components/agentesIa/PassoQuem.tsx')).toContain('placeholder="Ex.: Ana"');
  });

  it('3. o horário está em Configurações › Horário (o nome da aba)', () => {
    expect(ler('src/lib/access/abasConfiguracoes.ts')).toContain("label: 'Horário'");
    for (const texto of [ajuda('page:ai-agents-onde'), JSON.stringify(MODOS_DO_HORARIO)]) {
      expect(texto).toContain('Configurações › Horário');
      expect(texto).not.toContain('Horário de atendimento.');
      expect(texto).not.toContain('Configurações › Horário de atendimento');
    }
  });

  it('4. contatos novos: as últimas 24 horas', () => {
    expect(OPCOES_DE_CONTATOS.find((o) => o.valor === 'novos')?.descricao).toBe('Só quem começou a falar com a Loja nas últimas 24 horas.');
    expect(ajuda('page:ai-agents-onde')).toContain('nas últimas 24 horas');
  });

  it('5. depois de passar, só volta depois que a equipe responde', () => {
    expect(ajuda('page:ai-agents')).toContain('ele só volta quando alguém da equipe responder e a conversa ficar 12 horas sem mensagem da equipe');
  });

  it('6. o Gerente também muda', () => {
    expect(ler('src/components/agentesIa/PainelDoAgente.tsx')).toContain('só o Gestor ou o Gerente mudam.');
  });

  it('7. template, como no glossário', () => {
    expect(ler('src/components/agentesIa/PassoFollowup.tsx')).toContain('só sai template aprovado pela Meta');
    expect(ajuda('page:ai-agents-followup')).toContain('template aprovado pela Meta');
    expect(ajuda('page:ai-agents-followup')).not.toContain('modelo aprovado');
  });

  it('8. o aviso no sino: sem Gestor, o Gerente', () => {
    expect(ajuda('page:ai-agents-onde')).toContain('Sem ninguém, para o Gestor da Loja. Sem Gestor, para o Gerente.');
  });

  it('"ele não inventa" virou o que é verdade', () => {
    expect(ajuda('page:ai-agents-sabe')).not.toContain('não inventa');
    expect(ajuda('page:ai-agents-sabe')).toContain('A IA ainda pode errar: comece no Modo sugestão e confira.');
  });
});
