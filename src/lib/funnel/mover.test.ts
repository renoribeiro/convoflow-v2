import { describe, expect, it } from 'vitest';
import { decidirMovimento, etapaDoAlvo, etapaDoLead, nomeDaEtapa } from './mover';

const A = 'aaaaaaaa-0000-4000-8000-0000000000a1';
const B = 'aaaaaaaa-0000-4000-8000-0000000000b1';
const C = 'aaaaaaaa-0000-4000-8000-0000000000c1';
const ANA = 'aaaaaaaa-0000-4000-8000-000000000101';
const BETO = 'aaaaaaaa-0000-4000-8000-000000000102';

const ETAPAS = [
  { id: A, name: 'Novo contato', leads: [{ id: ANA, name: 'Ana Teste' }] },
  { id: B, name: 'Proposta', leads: [{ id: BETO, name: 'Beto Teste' }] },
  { id: C, name: 'Fechado', leads: [] },
];

describe('etapa de um alvo', () => {
  it('a própria coluna', () => expect(etapaDoAlvo(ETAPAS, C)).toBe(C));
  it('soltar em cima de outro cartão vale a etapa dele', () => expect(etapaDoAlvo(ETAPAS, BETO)).toBe(B));
  it('alvo desconhecido: nenhuma', () => expect(etapaDoAlvo(ETAPAS, 'outra-coisa')).toBeNull());
  it('etapa do cartão', () => expect(etapaDoLead(ETAPAS, ANA)).toBe(A));
});

describe('decidirMovimento: a regra única de arrastar e do menu', () => {
  it('outra etapa: move', () => {
    expect(decidirMovimento(ETAPAS, ANA, C)).toEqual({ leadId: ANA, de: A, para: C });
  });
  it('mesma etapa: nada a gravar', () => expect(decidirMovimento(ETAPAS, ANA, A)).toBeNull());
  it('etapa que não existe mais: nada', () => expect(decidirMovimento(ETAPAS, ANA, 'sumiu')).toBeNull());
  it('sem destino: nada', () => expect(decidirMovimento(ETAPAS, ANA, null)).toBeNull());
  it('cartão fora do quadro: nada', () => expect(decidirMovimento(ETAPAS, 'sumiu', C)).toBeNull());
  it('nome da etapa', () => {
    expect(nomeDaEtapa(ETAPAS, B)).toBe('Proposta');
    expect(nomeDaEtapa(ETAPAS, null)).toBeNull();
  });
});
