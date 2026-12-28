import { describe, it, expect } from 'vitest';
import {
  VARIAVEIS_POR_LUGAR,
  REGRA_DO_LUGAR,
  fichasDoLugar,
  variaveisQueNaoFuncionam,
  avisoDeVariaveis,
} from '@/lib/variaveis/porLugar';

const tokens = (l: Parameters<typeof fichasDoLugar>[0]) => fichasDoLugar(l).map((v) => v.token);

describe('listas por lugar', () => {
  it('chatbot: tem incoming_message e não tem email', () => {
    expect(tokens('chatbot')).toEqual(['name', 'first_name', 'phone', 'date', 'time', 'datetime', 'incoming_message']);
  });
  it('automação: tem email e não tem incoming_message', () => {
    expect(tokens('automacao')).toEqual(['name', 'first_name', 'phone', 'email', 'date', 'time', 'datetime']);
  });
  it('campanha: não tem contact_name nem date', () => {
    const t = tokens('campanha');
    expect(t).toEqual(['name', 'first_name', 'phone', 'email', 'nome', 'primeiro_nome', 'telefone']);
    expect(t).not.toContain('contact_name');
    expect(t).not.toContain('date');
  });
  it('follow up: não oferece operador nem name', () => {
    const t = tokens('followup');
    expect(t).toEqual(['contact_name', 'first_name', 'phone', 'email', 'nome', 'primeiro_nome', 'telefone']);
    expect(t).not.toContain('operador');
    expect(t).not.toContain('operator_name');
    expect(t).not.toContain('name');
  });
  it('as quatro listas existem', () => {
    expect(Object.keys(VARIAVEIS_POR_LUGAR).sort()).toEqual(['automacao', 'campanha', 'chatbot', 'followup']);
  });
});

describe('variaveisQueNaoFuncionam', () => {
  it('lista o que o lugar não aceita, sem repetir', () => {
    expect(variaveisQueNaoFuncionam('Oi {name}, {email} {email}', 'chatbot')).toEqual(['{email}']);
    expect(variaveisQueNaoFuncionam('Sua mensagem: {incoming_message}', 'automacao')).toEqual(['{incoming_message}']);
    expect(variaveisQueNaoFuncionam('Oi {contact_name} em {date}', 'campanha')).toEqual(['{contact_name}', '{date}']);
  });
  it('follow up aceita chaves simples e duplas, mas {name} sai com chaves', () => {
    expect(variaveisQueNaoFuncionam('{{primeiro_nome}} {contact_name} {{telefone}}', 'followup')).toEqual([]);
    expect(variaveisQueNaoFuncionam('Oi {name} e {{operador}}', 'followup')).toEqual(['{name}', '{{operador}}']);
  });
  it('variável do próprio bot ou da automação conta como aceita', () => {
    expect(variaveisQueNaoFuncionam('Cidade: {cidade}', 'chatbot', ['cidade'])).toEqual([]);
    expect(variaveisQueNaoFuncionam('Cidade: {cidade}', 'automacao', ['cidade'])).toEqual([]);
  });
  it('tolera espaço dentro das chaves e ignora spintax e números', () => {
    expect(variaveisQueNaoFuncionam('Oi { first_name }', 'campanha')).toEqual([]);
    expect(variaveisQueNaoFuncionam('{Olá|Oi} tudo bem? {{1}}', 'campanha')).toEqual([]);
  });
  it('chaves duplas fora do follow up não valem', () => {
    expect(variaveisQueNaoFuncionam('Oi {{name}}', 'campanha')).toEqual(['{{name}}']);
  });
  it('texto vazio não tem problema', () => {
    expect(variaveisQueNaoFuncionam('', 'chatbot')).toEqual([]);
    expect(variaveisQueNaoFuncionam(null, 'chatbot')).toEqual([]);
  });
});

describe('avisoDeVariaveis e regra', () => {
  it('frase pronta lista as variáveis', () => {
    expect(avisoDeVariaveis(['{x}', '{y}'])).toBe(
      'Estas variáveis não funcionam aqui e chegariam ao cliente com as chaves: {x}, {y}. Troque ou apague antes de salvar.'
    );
  });
  it('campanha e follow up bloqueiam; chatbot e automação só avisam', () => {
    expect(REGRA_DO_LUGAR).toEqual({ chatbot: 'avisar', automacao: 'avisar', campanha: 'bloquear', followup: 'bloquear' });
  });
});

describe('conferirTextos', () => {
  it('junta os textos, sem repetir, e devolve a frase e a regra do lugar', async () => {
    const { conferirTextos } = await import('@/lib/variaveis/porLugar');
    const r = conferirTextos(['Oi {name}', 'Até {date}', null, 'Oi {name}'], 'campanha');
    expect(r.fora).toEqual(['{date}']);
    expect(r.regra).toBe('bloquear');
    expect(r.mensagem).toContain('{date}');
  });
  it('tudo certo: sem frase', async () => {
    const { conferirTextos } = await import('@/lib/variaveis/porLugar');
    expect(conferirTextos(['Oi {first_name}'], 'chatbot').mensagem).toBeNull();
  });
});

describe('listas do código batem com a fonte única', async () => {
  const { SYSTEM_VARIABLES } = await import('@/lib/chatbot/flowConstants');
  it('as fichas do chatbot são as de SYSTEM_VARIABLES', () => {
    expect(SYSTEM_VARIABLES.map((v) => v.token)).toEqual(tokens('chatbot'));
  });
});
