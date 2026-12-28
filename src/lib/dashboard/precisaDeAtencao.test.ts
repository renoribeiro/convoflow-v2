import { describe, it, expect } from 'vitest';
import {
  fraseAbaixoDoPrazo,
  fraseDoQueFaltou,
  montarPainel,
  type LeituraDoPainel,
  type RespostaDoPainel,
} from './precisaDeAtencao';

const ok = (r: Partial<RespostaDoPainel> = {}): LeituraDoPainel => ({
  data: { total: 0, abaixo_do_prazo: null, itens: [], ...r },
  isError: false,
  isLoading: false,
});
const falhou: LeituraDoPainel = { data: undefined, isError: true, isLoading: false };
const lendo: LeituraDoPainel = { data: undefined, isError: false, isLoading: true };

describe('montarPainel (checkup 2026-12, C19)', () => {
  it('carregando enquanto alguma leitura não terminou', () => {
    expect(montarPainel({ no_reply: ok(), overdue_followup: lendo, stalled_contact: falhou }).estado).toBe('carregando');
  });

  it('as três falharam: erro', () => {
    expect(montarPainel({ no_reply: falhou, overdue_followup: falhou, stalled_contact: falhou }).estado).toBe('erro');
  });

  it('uma falhou: parcial, nunca vazio', () => {
    const p = montarPainel({ no_reply: ok(), overdue_followup: falhou, stalled_contact: ok() });
    expect(p.estado).toBe('parcial');
    expect(p.faltando).toEqual(['overdue_followup']);
  });

  it('vazio só com as três lidas', () => {
    expect(montarPainel({ no_reply: ok(), overdue_followup: ok(), stalled_contact: ok() }).estado).toBe('vazio');
  });

  it('releitura em segundo plano falhou com dado na tela: o dado fica', () => {
    const comDado: LeituraDoPainel = {
      data: { total: 1, abaixo_do_prazo: 0, itens: [{ ref_id: 'c', contato_id: 'k', contato_nome: 'X', desde: '2026-12-20T00:00:00Z', detalhe: null }] },
      isError: true,
      isLoading: false,
    };
    const p = montarPainel({ no_reply: comDado, overdue_followup: ok(), stalled_contact: ok() });
    expect(p.estado).toBe('pronto');
    expect(p.itens).toHaveLength(1);
    expect(p.faltando).toEqual([]);
  });

  it('total é o real de cada leitura; o follow up carrega o id para "Concluir"', () => {
    const p = montarPainel({
      no_reply: ok({ total: 89, abaixo_do_prazo: 1 }),
      overdue_followup: ok({ total: 2, itens: [{ ref_id: 'f1', contato_id: null, contato_nome: '', desde: '2026-12-20T00:00:00Z', detalhe: 'Ligar' }] }),
      stalled_contact: ok({ total: 4 }),
    });
    expect(p.total).toBe(95);
    expect(p.counts).toEqual({ no_reply: 89, overdue_followup: 2, stalled_contact: 4 });
    expect(p.abaixoDoPrazo).toBe(1);
    expect(p.itens[0]).toMatchObject({ followupId: 'f1', contactName: 'Contato', detail: 'Ligar', href: '/dashboard/followups' });
  });

  it('Superadmin sem Conta: estado próprio, nada lido', () => {
    const p = montarPainel({ no_reply: ok(), overdue_followup: ok(), stalled_contact: ok() }, { semConta: true, semConversas: true });
    expect(p.estado).toBe('semConta');
    expect(p.itens).toEqual([]);
    expect(p.conversasOcultas).toBe(false);
  });

  it('Superadmin com Conta: conversas fora de propósito não contam como falta', () => {
    const naoPedida: LeituraDoPainel = { data: undefined, isError: false, isLoading: false };
    const p = montarPainel({ no_reply: naoPedida, overdue_followup: ok(), stalled_contact: ok() }, { semConversas: true });
    expect(p.estado).toBe('vazio');
    expect(p.faltando).toEqual([]);
    expect(p.conversasOcultas).toBe(true);
    expect(p.abaixoDoPrazo).toBeNull();
    expect(montarPainel({ no_reply: naoPedida, overdue_followup: falhou, stalled_contact: falhou }, { semConversas: true }).estado).toBe('erro');
    expect(montarPainel({ no_reply: naoPedida, overdue_followup: falhou, stalled_contact: ok() }, { semConversas: true }).faltando).toEqual(['overdue_followup']);
  });

  it('sem opções, ninguém tem conversas ocultas', () => {
    expect(montarPainel({ no_reply: ok(), overdue_followup: ok(), stalled_contact: ok() }).conversasOcultas).toBe(false);
  });

  it('sem a leitura de conversas, não há número "abaixo do prazo"', () => {
    expect(montarPainel({ no_reply: falhou, overdue_followup: ok(), stalled_contact: ok() }).abaixoDoPrazo).toBeNull();
  });
});

describe('frases do painel', () => {
  it('o que faltou, com vírgula e "e"', () => {
    expect(fraseDoQueFaltou(['no_reply'])).toBe('Não foi possível ver as conversas sem resposta.');
    expect(fraseDoQueFaltou(['no_reply', 'overdue_followup', 'stalled_contact'])).toBe(
      'Não foi possível ver as conversas sem resposta, os follow ups atrasados e os contatos parados no funil.',
    );
  });
  it('abaixo do prazo: singular, plural e nada', () => {
    expect(fraseAbaixoDoPrazo(0)).toBeNull();
    expect(fraseAbaixoDoPrazo(1)).toBe('Agora, 1 conversa espera resposta há menos de 2 horas. Ela entra aqui quando passar de 2 horas.');
    expect(fraseAbaixoDoPrazo(3)).toMatch(/^Agora, 3 conversas esperam/);
  });
});
