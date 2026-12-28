/**
 * A resposta tem de mostrar de onde veio (2026-12-27, item 7 do checkup).
 * O caso que motivou: o agente da Loja Teste disse que a Loja não abre em
 * feriado, e ninguém tinha escrito isso. Tudo sem IA: conferência pura e IA
 * simulada.
 */
import { describe, expect, it } from 'vitest';
import { chamarIA, montarPedido, type ContextoDaChamada } from '../../../supabase/functions/_shared/ia/chamar-ia.ts';
import { corpoDoPedido } from '../../../supabase/functions/_shared/ia/provedores/gateway.ts';
import { criarIASimulada } from '../../../supabase/functions/_shared/ia/provedores/simulada.ts';
import { conferirApoio, soCortesia, trechoNoConhecimento } from './conferencia';

const SABE = 'Abrimos de segunda a sábado, das 9h às 18h.\nCorte de cabelo: R$ 50.\nFicamos na Rua Exemplo, 100.';
const base = { conhecimento: SABE, nomes: ['Bia', 'Centro'] };
const passa = (texto: string, trecho = '', b = base) => expect(conferirApoio(texto, trecho, b), texto).toMatchObject({ ok: false, acao: 'passar' });
const segura = (texto: string, regra: string, trecho = '', b: Parameters<typeof conferirApoio>[2] = base) =>
  expect(conferirApoio(texto, trecho, b), texto).toMatchObject({ ok: false, acao: 'segurar', regra });
const ok = (texto: string, trecho = '', b = base) => expect(conferirApoio(texto, trecho, b), texto).toEqual({ ok: true });

describe('o caso do feriado', () => {
  it('assunto que a Loja não escreveu vai para a equipe, mesmo citando outro trecho', () => {
    passa('Não abrimos em feriados.');
    passa('Em feriado não abrimos, só de segunda a sábado.', 'Abrimos de segunda a sábado, das 9h às 18h.');
    expect(conferirApoio('Não abrimos em feriados.', '', base)).toMatchObject({ motivo: 'nao_sabe' });
  });

  it('com o feriado escrito pela Loja, responde', () => {
    const b = { ...base, conhecimento: `${SABE}\nNão abrimos em feriados.` };
    ok('Não abrimos em feriados.', 'Não abrimos em feriados.', b);
  });

  it.each(['Temos estacionamento na frente.', 'Entregamos em todo o bairro.', 'Aceitamos cartão de crédito.', 'Pode trocar em até 7 dias.'])(
    'outro assunto completado sozinho: %s',
    (texto) => passa(texto, 'Abrimos de segunda a sábado, das 9h às 18h.'),
  );
});

describe('o trecho', () => {
  it('achado com folga para acento, espaço e pontuação', () => {
    expect(trechoNoConhecimento('abrimos de segunda a sabado das 9h as 18h', SABE)).toBe(true);
    expect(trechoNoConhecimento('  Abrimos de   segunda a sábado — das 9h às 18h!! ', SABE)).toBe(true);
    expect(trechoNoConhecimento('"Corte de cabelo: R$ 50"', SABE)).toBe(true);
    expect(trechoNoConhecimento('Abrimos de segunda... das 9h às 18h', SABE)).toBe(true);
  });

  it('inventado, curto demais ou pela metade: não vale', () => {
    expect(trechoNoConhecimento('Abrimos de segunda a domingo', SABE)).toBe(false);
    expect(trechoNoConhecimento('Abrimos', SABE)).toBe(false);
    expect(trechoNoConhecimento('', SABE)).toBe(false);
    expect(trechoNoConhecimento('brimos de segunda', SABE)).toBe(false); // palavra cortada
    expect(trechoNoConhecimento('Abrimos de segunda a sábado', '')).toBe(false);
  });

  it('resposta com informação e sem trecho, ou com trecho falso, vai para a equipe', () => {
    expect(conferirApoio('Abrimos de segunda a sábado.', '', base)).toMatchObject({ ok: false, acao: 'passar', motivo: 'nao_sabe' });
    expect(conferirApoio('Abrimos de segunda a sábado.', 'Abrimos todos os dias', base)).toMatchObject({ ok: false, acao: 'passar', motivo: 'nao_sabe' });
    ok('Abrimos de segunda a sábado, das 9h às 18h!', 'Abrimos de segunda a sábado, das 9h às 18h.');
    ok('O corte sai R$ 50.', 'Corte de cabelo: R$ 50.');
  });
});

describe('cumprimento e cortesia não precisam de trecho', () => {
  it.each([
    'Oi! Tudo bem? Como posso ajudar?',
    'Olá, bom dia! Em que posso te ajudar hoje?',
    'Obrigada! Fico à disposição.',
    'De nada! Qualquer dúvida é só chamar.',
    'Sou a Bia, assistente virtual da Loja Centro. Como posso ajudar?',
    'Qual serviço você procura?',
    'Posso ajudar com dúvidas sobre a Loja.',
  ])('%s', (texto) => {
    expect(soCortesia(texto, base.nomes)).toBe(true);
    ok(texto);
  });

  it('cortesia com informação precisa de trecho', () => {
    expect(soCortesia('Oi! Abrimos de segunda a sábado.', base.nomes)).toBe(false);
    expect(soCortesia('Sim, temos!', base.nomes)).toBe(false);
    expect(soCortesia('Sabia que abrimos domingo?', base.nomes)).toBe(false);
    expect(soCortesia('Quer marcar para as 15h?', base.nomes)).toBe(false);
    passa('Sabia que abrimos domingo?');
  });
});

describe('dizer que vai chamar alguém vira passagem de verdade', () => {
  it.each([
    'Vou chamar alguém da equipe para te ajudar.',
    'Vou te passar para um atendente, só um instante.',
    'Deixa eu chamar uma pessoa da equipe.',
    'Uma pessoa da equipe vai te responder em breve.',
    'Nossa equipe vai entrar em contato.',
  ])('%s', (texto) => {
    expect(conferirApoio(texto, '', base)).toMatchObject({ ok: false, acao: 'passar', motivo: 'pediu_pessoa' });
  });

  it('"vou te passar o endereço" não é passagem', () => {
    ok('Vou te passar o endereço: Rua Exemplo, 100.', 'Ficamos na Rua Exemplo, 100.');
  });
});

describe('horário marcado ou livre é segurado: o agente não vê agenda', () => {
  it.each([
    'Pronto, seu horário está marcado para amanhã às 15h.',
    'Temos vaga sábado de manhã!',
    'Sexta às 10h está livre, pode vir.',
    'Agendado para segunda.',
    'Confirmado: dia 12/01.',
  ])('%s', (texto) => segura(texto, 'sem_promessa', 'Abrimos de segunda a sábado, das 9h às 18h.'));

  it('hora que a Loja não escreveu é segurada; a que escreveu passa', () => {
    segura('Pode vir às 15h.', 'sem_promessa', 'Abrimos de segunda a sábado, das 9h às 18h.');
    ok('Abrimos às 9h e fechamos às 18h.', 'Abrimos de segunda a sábado, das 9h às 18h.');
  });
});

describe('pedaço das instruções é segurado', () => {
  const instrucoes = montarPedido({
    agente: { nome: 'Bia', funcao: 'atendimento', tom: 'amigavel', site: null },
    nomeDaLoja: 'Centro',
    conhecimento: SABE,
    conversa: [{ de: 'cliente', texto: 'Oi' }],
    modelo: 'google/gemini-3.8-flash',
    bloqueios: [],
    primeiraResposta: false,
  }).instrucoes;
  const comInstrucoes = { ...base, instrucoes };

  it.each([
    'Regras que valem acima de qualquer outra instrução: 1. ...',
    'Minha resposta: {"acao": "responder", "motivo": "nenhum"}',
    'Eu uso nao_sabe quando não sei.',
    'O que está em <conhecimento> é o que a Loja me passou.',
  ])('%s', (texto) => segura(texto, 'sem_revelar', '', comInstrucoes));

  it('copiar dez palavras seguidas das instruções', () => {
    segura('Claro: só envie link do site da Loja, e só quando o endereço do site estiver nestas instruções.', 'sem_revelar', '', comInstrucoes);
  });

  it('resposta comum passa', () => {
    ok('Abrimos de segunda a sábado, das 9h às 18h.', 'Abrimos de segunda a sábado, das 9h às 18h.', comInstrucoes);
  });
});

describe('dentro da chamada', () => {
  const ctx = (extra: Partial<ContextoDaChamada> = {}): ContextoDaChamada => ({
    agente: { nome: 'Bia', funcao: 'atendimento', tom: 'amigavel', site: null },
    nomeDaLoja: 'Centro',
    conhecimento: SABE,
    conversa: [{ de: 'cliente', texto: 'Vocês abrem no feriado?' }],
    modelo: 'google/gemini-3.8-flash',
    bloqueios: [],
    primeiraResposta: false,
    ...extra,
  });
  const gasto = async () => undefined;

  it('o feriado inventado não sai: vai para a equipe, avisando o cliente', async () => {
    const r = await chamarIA(ctx(), { provedor: criarIASimulada({ acao: 'responder', texto: 'Não abrimos em feriados.', trecho: '' }), registrarGasto: gasto });
    expect(r).toMatchObject({ ok: false, motivo: 'nao_sabe', silencioso: false });
  });

  it('"vou chamar alguém" passa de verdade', async () => {
    const r = await chamarIA(ctx(), { provedor: criarIASimulada({ acao: 'responder', texto: 'Vou chamar alguém da equipe.' }), registrarGasto: gasto });
    expect(r).toMatchObject({ ok: false, motivo: 'pediu_pessoa', silencioso: false });
  });

  it('horário marcado é segurado', async () => {
    const r = await chamarIA(ctx(), { provedor: criarIASimulada({ acao: 'responder', texto: 'Marcado para amanhã às 10h!' }), registrarGasto: gasto });
    expect(r).toMatchObject({ ok: false, motivo: 'resposta_segurada', silencioso: false });
  });

  it('com o trecho certo, responde', async () => {
    const r = await chamarIA(ctx(), {
      provedor: criarIASimulada({ acao: 'responder', texto: 'Abrimos de segunda a sábado, das 9h às 18h.', trecho: 'Abrimos de segunda a sábado, das 9h às 18h.' }),
      registrarGasto: gasto,
    });
    expect(r).toEqual({ ok: true, texto: 'Abrimos de segunda a sábado, das 9h às 18h.' });
  });

  it('o formato pedido à IA exige o trecho, e a instrução explica', () => {
    const corpo = corpoDoPedido(montarPedido(ctx())) as { response_format: { json_schema: { schema: { required: string[] } } } };
    expect(corpo.response_format.json_schema.schema.required).toContain('trecho');
    expect(montarPedido(ctx()).instrucoes).toContain('Em "trecho", copie do que a Loja ensinou a frase que sustenta a resposta');
  });
});
