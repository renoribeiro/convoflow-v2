/**
 * Envio automático seguro (2026-12-26): origem gravada, "não receber", freio
 * de repetição de etapa, janela de 24h que não conferiu, inscrição repetida.
 * Lado servidor: supabase/functions/_shared/envio-automatico.ts, usado por
 * job-worker, automation-processor e process-followup-dispatch.
 */
import { describe, expect, it } from 'vitest';
import {
  LIMITE_REPETICAO_DE_ETAPA,
  MOTIVO_NAO_RECEBER,
  MOTIVO_REPETICAO_DE_ETAPA,
  MENSAGEM_JA_NA_SEQUENCIA,
  JANELA_DA_RESERVA_MINUTOS,
  contatoPediuParaNaoReceber,
  decidirJanela,
  decidirNovaTentativa,
  desdeDaRepeticao,
  fimDaReserva,
  idDoProvedor,
  linhaDaMensagemAutomatica,
  origemDoEnvio,
  repeticaoDeEtapaExcedida,
  resultadoDoEnvio,
  inscricaoRepetida,
} from '../../../supabase/functions/_shared/envio-automatico';

describe('origem da mensagem automática (C13)', () => {
  it('usa o source do job e, sem ele, "automation"', () => {
    expect(origemDoEnvio({ source: 'automation' })).toBe('automation');
    expect(origemDoEnvio({})).toBe('automation');
    expect(origemDoEnvio({ source: '' })).toBe('automation');
    expect(origemDoEnvio({ source: 42 })).toBe('automation');
  });

  it('a linha nasce como bot, com source, antes do envio', () => {
    const l = linhaDaMensagemAutomatica({
      contactId: 'aaaaaaaa-0000-4000-8000-000000000001',
      tenantId: 'aaaaaaaa-0000-4000-8000-000000000002',
      instanceId: 'aaaaaaaa-0000-4000-8000-000000000003',
      content: 'Oi',
      source: 'automation',
    });
    expect(l).toMatchObject({ direction: 'outbound', is_from_bot: true, source: 'automation', status: 'pending', content: 'Oi' });
    expect(l).not.toHaveProperty('evolution_message_id');
  });

  it('sem id do provedor devolve null, nunca "unknown"', () => {
    expect(idDoProvedor({})).toBeNull();
    expect(idDoProvedor(null)).toBeNull();
    expect(idDoProvedor({ key: { id: 'ABC' } })).toBe('ABC');
    expect(idDoProvedor({ messages: [{ id: 'wamid.X' }] })).toBe('wamid.X');
  });

  it('envio que falhou fica failed com o motivo, nunca sent', () => {
    expect(resultadoDoEnvio({ saiu: true, id: 'ABC' })).toEqual({ status: 'sent', evolution_message_id: 'ABC' });
    expect(resultadoDoEnvio({ saiu: true, id: null })).toEqual({ status: 'sent' });
    const f = resultadoDoEnvio({ saiu: false, erro: 'x'.repeat(500) });
    expect(f.status).toBe('failed');
    expect(String(f.error_message).length).toBeLessThanOrEqual(200);
    expect(f).not.toHaveProperty('evolution_message_id');
  });
});

describe('quem pediu para não receber (A2)', () => {
  it('só true bloqueia', () => {
    expect(contatoPediuParaNaoReceber({ opt_out_mass_message: true })).toBe(true);
    expect(contatoPediuParaNaoReceber({ opt_out_mass_message: false })).toBe(false);
    expect(contatoPediuParaNaoReceber({ opt_out_mass_message: null })).toBe(false);
    expect(contatoPediuParaNaoReceber(null)).toBe(false);
  });
  it('o motivo é a frase combinada', () => {
    expect(MOTIVO_NAO_RECEBER).toBe('O contato pediu para não receber mensagens automáticas.');
  });
});

describe('freio de repetição de etapa (A3)', () => {
  it('limite baixo e nomeado: 3 vezes em 10 minutos', () => {
    expect(LIMITE_REPETICAO_DE_ETAPA).toEqual({ maximo: 3, janelaMinutos: 10 });
  });
  it('2 rodadas passam, a 4ª (já 3 antes) para', () => {
    expect(repeticaoDeEtapaExcedida(0)).toBe(false);
    expect(repeticaoDeEtapaExcedida(2)).toBe(false);
    expect(repeticaoDeEtapaExcedida(3)).toBe(true);
    expect(repeticaoDeEtapaExcedida(9)).toBe(true);
  });
  it('a janela conta 10 minutos para trás', () => {
    const agora = new Date('2026-12-26T12:00:00.000Z');
    expect(desdeDaRepeticao(agora)).toBe('2026-12-26T11:50:00.000Z');
  });
  it('o motivo é a frase combinada', () => {
    expect(MOTIVO_REPETICAO_DE_ETAPA).toBe(
      'Parada para não repetir sem fim: esta automação já rodou 3 vezes para este contato em 10 minutos.',
    );
  });
});

describe('janela de 24h que não conferiu (A5)', () => {
  it('erro do RPC não é "dentro": é "não conferiu"', () => {
    expect(decidirJanela({ erro: true, dentro: null })).toBe('nao_conferiu');
    expect(decidirJanela({ erro: true, dentro: true })).toBe('nao_conferiu');
    expect(decidirJanela({ erro: false, dentro: true })).toBe('dentro');
    expect(decidirJanela({ erro: false, dentro: false })).toBe('fora');
    expect(decidirJanela({ erro: false, dentro: null })).toBe('nao_conferiu');
  });
  it('recoloca em 5 minutos até o limite de tentativas e depois falha', () => {
    const agora = new Date('2026-12-26T12:00:00.000Z');
    const a = decidirNovaTentativa({ tentativasFeitas: 1, maximo: 3, agora });
    expect(a.acao).toBe('recolocar');
    if (a.acao === 'recolocar') {
      expect(a.em.toISOString()).toBe('2026-12-26T12:05:00.000Z');
      expect(a.motivo).toMatch(/janela de 24 horas/i);
    }
    expect(decidirNovaTentativa({ tentativasFeitas: 2, maximo: 3, agora }).acao).toBe('recolocar');
    const f = decidirNovaTentativa({ tentativasFeitas: 3, maximo: 3, agora });
    expect(f.acao).toBe('falhar');
    expect(decidirNovaTentativa({ tentativasFeitas: 1, maximo: null, agora }).acao).toBe('recolocar');
  });
});

describe('inscrição repetida e reserva do passo (A4)', () => {
  it('reconhece o índice único e o aviso do gatilho', () => {
    expect(inscricaoRepetida({ code: '23505', message: 'duplicate key value violates unique constraint "uq_fsenr_sequencia_contato_ativo"' })).toBe(MENSAGEM_JA_NA_SEQUENCIA);
    expect(inscricaoRepetida({ code: 'CF422', message: MENSAGEM_JA_NA_SEQUENCIA })).toBe(MENSAGEM_JA_NA_SEQUENCIA);
    expect(inscricaoRepetida({ code: '23505', message: 'outra chave "idx_x"' })).toBeNull();
    expect(inscricaoRepetida(null)).toBeNull();
  });
  it('a reserva do passo vence em alguns minutos', () => {
    const agora = new Date('2026-12-26T12:00:00.000Z');
    expect(JANELA_DA_RESERVA_MINUTOS).toBe(10);
    expect(fimDaReserva(agora)).toBe('2026-12-26T12:10:00.000Z');
  });
});
