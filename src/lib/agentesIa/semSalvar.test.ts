import { describe, expect, it } from 'vitest';
import type { AgenteIa } from '@/hooks/useAgentesIa';
import { lerHorario, lerPassagem } from './passos';
import { mudouFollowup, mudouOnde, mudouQuem, mudouSabe } from './semSalvar';

const AGENTE = {
  nome: 'Bia',
  funcao: 'atendimento',
  tom: 'amigavel',
  instancias: ['b', 'a'],
  horario: { modo: 'personalizado', dias: [1, 2], inicio: '09:00', fim: '18:00' },
  passagem: { palavras: ['troca'], depoisDeMensagens: 10, mensagem: 'Já chamo alguém.' },
  contatos: 'todos',
  site: 'exemplo.com.br',
  modo_sugestao: true,
  followup_ligado: false,
  followup_sequencia_id: null,
} as unknown as AgenteIa;

const telaOnde = () => ({
  instancias: ['a', 'b'],
  horario: { ...lerHorario(AGENTE.horario), dias: [2, 1] },
  passagem: lerPassagem(AGENTE.passagem),
  palavras: 'troca',
  depois: '10',
  contatos: 'todos',
  site: 'exemplo.com.br ',
  modoSugestao: true,
});

describe('o que ainda não foi salvo (C17)', () => {
  it('Quem é: igual ao salvo não conta; nome, trabalho ou jeito diferente conta', () => {
    expect(mudouQuem(AGENTE, { nome: ' Bia ', funcao: 'atendimento', tom: 'amigavel' })).toBe(false);
    expect(mudouQuem(AGENTE, { nome: 'Ana', funcao: 'atendimento', tom: 'amigavel' })).toBe(true);
    expect(mudouQuem(AGENTE, { nome: 'Bia', funcao: 'vendas', tom: 'amigavel' })).toBe(true);
    expect(mudouQuem(AGENTE, { nome: 'Bia', funcao: 'atendimento', tom: 'profissional' })).toBe(true);
  });

  it('Quem é, agente novo: a tela em branco não conta, um nome digitado conta', () => {
    expect(mudouQuem(null, { nome: '', funcao: '', tom: 'amigavel' })).toBe(false);
    expect(mudouQuem(null, { nome: 'Ana', funcao: '', tom: 'amigavel' })).toBe(true);
  });

  it('O que ele sabe: só texto escrito e não adicionado conta', () => {
    expect(mudouSabe({ texto: '  ', pergunta: '', resposta: '' })).toBe(false);
    expect(mudouSabe({ texto: 'Abrimos às 9h', pergunta: '', resposta: '' })).toBe(true);
    expect(mudouSabe({ texto: '', pergunta: '', resposta: 'Sim' })).toBe(true);
  });

  it('Onde e quando: mesma escolha em outra ordem ou com espaço sobrando não conta', () => {
    expect(mudouOnde(AGENTE, telaOnde())).toBe(false);
  });

  it('Onde e quando: cada campo mudado conta', () => {
    const casos: Array<Partial<ReturnType<typeof telaOnde>>> = [
      { instancias: ['a'] },
      { horario: { ...lerHorario(AGENTE.horario), fim: '17:00' } },
      { horario: { ...lerHorario(AGENTE.horario), modo: 'sempre' } },
      { passagem: { ...lerPassagem(AGENTE.passagem), mensagem: 'Outra mensagem' } },
      { palavras: 'troca, devolução' },
      { depois: '' },
      { contatos: 'novos' },
      { site: '' },
      { modoSugestao: false },
    ];
    for (const c of casos) expect(mudouOnde(AGENTE, { ...telaOnde(), ...c }), JSON.stringify(c)).toBe(true);
  });

  it('Follow up: ligar conta; escolher sequência com ele desligado não conta', () => {
    expect(mudouFollowup(AGENTE, { ligado: false, sequenciaId: null })).toBe(false);
    expect(mudouFollowup(AGENTE, { ligado: true, sequenciaId: null })).toBe(true);
    expect(mudouFollowup(AGENTE, { ligado: false, sequenciaId: 'x' })).toBe(false);
  });
});
