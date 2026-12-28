import { describe, it, expect } from 'vitest';
import {
  validateFlowForPublish,
  variaveisGravadasPelosBlocos,
  condicaoSempreFalsa,
} from '@/lib/chatbot/flowEngine';

type N = { id: string; node_type: any; data: any };
type E = { source_node_id: string; target_node_id: string; source_handle: string };

const e = (a: string, b: string, h = 'default'): E => ({ source_node_id: a, target_node_id: b, source_handle: h });

describe('variaveisGravadasPelosBlocos', () => {
  it('lê pergunta e Salvar Variável, e ignora vazios', () => {
    const nodes: N[] = [
      { id: 'q', node_type: 'ask_question', data: { save_to_variable: 'cidade' } },
      { id: 'q2', node_type: 'ask_question', data: { save_to_variable: '' } },
      { id: 'v', node_type: 'set_variable', data: { variable_name: 'plano', value: 'x' } },
      { id: 'o', node_type: 'show_options', data: { options: [{ id: 'a', label: 'A', value: 'valor_a' }] } },
    ];
    expect([...variaveisGravadasPelosBlocos(nodes)].sort()).toEqual(['cidade', 'plano']);
  });
});

describe('condicaoSempreFalsa', () => {
  const gravadas = new Set(['cidade']);
  it('variável de sistema e primeiro_contato nunca são sempre falsas', () => {
    expect(condicaoSempreFalsa('name', gravadas)).toBe(false);
    expect(condicaoSempreFalsa('incoming_message', gravadas)).toBe(false);
    expect(condicaoSempreFalsa('primeiro_contato', gravadas)).toBe(false);
  });
  it('variável gravada por um bloco não é', () => {
    expect(condicaoSempreFalsa('cidade', gravadas)).toBe(false);
  });
  it('variável que ninguém grava é', () => {
    expect(condicaoSempreFalsa('fantasma', gravadas)).toBe(true);
  });
});

describe('validateFlowForPublish: condição sempre falsa', () => {
  const base: N[] = [
    { id: 'start', node_type: 'start', data: {} },
    { id: 'c', node_type: 'condition', data: { variable: 'fantasma', operator: 'equals', value: 'x' } },
    { id: 'fim', node_type: 'end_flow', data: {} },
  ];
  const edges = [e('start', 'c'), e('c', 'fim', 'true'), e('c', 'fim', 'false')];

  it('recusa condição alcançável cuja variável ninguém grava', () => {
    const res = validateFlowForPublish(base, edges);
    expect(res.valid).toBe(false);
    expect(res.blockErrors['c']).toContain('Falso');
    expect(res.blockErrors['c']).toContain('{fantasma}');
  });

  it('aceita quando um bloco grava a variável', () => {
    const nodes: N[] = [
      { id: 'start', node_type: 'start', data: {} },
      { id: 'q', node_type: 'ask_question', data: { message: 'Cidade?', save_to_variable: 'fantasma' } },
      base[1]!,
      base[2]!,
    ];
    const res = validateFlowForPublish(nodes, [e('start', 'q'), e('q', 'c'), e('c', 'fim', 'true'), e('c', 'fim', 'false')]);
    expect(res.valid).toBe(true);
  });

  it('aceita variável de sistema', () => {
    const nodes = [base[0]!, { ...base[1]!, data: { variable: 'primeiro_contato', operator: 'equals', value: 'sim' } }, base[2]!];
    expect(validateFlowForPublish(nodes, edges).valid).toBe(true);
  });

  it('bloco solto, que não se alcança a partir do Início, não impede publicar', () => {
    const nodes: N[] = [
      { id: 'start', node_type: 'start', data: {} },
      { id: 'm', node_type: 'send_text', data: { message: 'oi' } },
      { id: 'fim', node_type: 'end_flow', data: {} },
      { id: 'solto', node_type: 'condition', data: { variable: 'fantasma', operator: 'equals', value: 'x' } },
    ];
    const es = [e('start', 'm'), e('m', 'fim'), e('solto', 'fim', 'true'), e('solto', 'fim', 'false')];
    expect(validateFlowForPublish(nodes, es).valid).toBe(true);
  });
});

describe('validateFlowForPublish: Enviar Texto vazio', () => {
  it('recusa Enviar Texto alcançável sem mensagem', () => {
    const nodes: N[] = [
      { id: 'start', node_type: 'start', data: {} },
      { id: 'm', node_type: 'send_text', data: { message: '   ' } },
      { id: 'fim', node_type: 'end_flow', data: {} },
    ];
    const res = validateFlowForPublish(nodes, [e('start', 'm'), e('m', 'fim')]);
    expect(res.valid).toBe(false);
    expect(res.blockErrors['m']).toContain('texto');
  });
});

describe('avisoDeVariaveisDoBot', () => {
  it('avisa de {email} num texto do bot e aceita a variável que o bot grava', async () => {
    const { avisoDeVariaveisDoBot } = await import('@/lib/chatbot/flowEngine');
    const nodes: N[] = [
      { id: 'q', node_type: 'ask_question', data: { message: 'Qual sua cidade?', save_to_variable: 'cidade' } },
      { id: 'm', node_type: 'send_text', data: { message: 'Oi {first_name}, {cidade} e {email}' } },
    ];
    const aviso = avisoDeVariaveisDoBot(nodes);
    expect(aviso).toContain('{email}');
    expect(aviso).not.toContain('{cidade}');
    expect(aviso).not.toContain('{first_name}');
  });
  it('sem problema, sem aviso', async () => {
    const { avisoDeVariaveisDoBot } = await import('@/lib/chatbot/flowEngine');
    expect(avisoDeVariaveisDoBot([{ node_type: 'send_text', data: { message: 'Oi {name}' } }])).toBeNull();
  });
});
