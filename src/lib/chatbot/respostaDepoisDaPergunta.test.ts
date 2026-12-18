/**
 * O chatbot só toma como resposta o que chegou DEPOIS da pergunta, pede o nome
 * de novo uma vez, e a ação "Atualizar contato" › Nome confere o nome
 * (2026-12-17).
 *
 * Caso real de 2026-12-16: o cliente escreveu "Pode enviar" 0,35 s antes de o
 * bot perguntar "Como podemos te chamar?", a mensagem foi tomada como resposta
 * e o contato virou "Pode Enviar". E, noutra Loja, uma automação gravava a
 * mensagem inteira do cliente como nome e o marcava como digitado pela equipe.
 *
 * Lado servidor: supabase/functions/_shared/chatbot-engine.ts (a hora da
 * pergunta, chegouAntesDaPergunta, a pergunta repetida), os três webhooks (a
 * hora em que receberam), process-chatbot-message (passa a hora ao motor) e
 * _shared/nome-por-automacao.ts (a ação das automações).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PEDIR_O_NOME_DE_NOVO,
  VAR_PERGUNTOU_EM,
  chegouAntesDaPergunta,
  processChatbotMessage,
} from '../../../supabase/functions/_shared/chatbot-engine';
import { gravarNomePorAutomacao } from '../../../supabase/functions/_shared/nome-por-automacao';
import { FEATURE_HELP } from '@/lib/help/featureHelp';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const fonte = (arquivo: string) => fs.readFileSync(path.join(RAIZ, 'supabase', 'functions', arquivo), 'utf8');

const PERGUNTOU = '2026-12-16T11:37:50.300Z';
const ANTES = '2026-12-16T11:37:49.700Z';
const DEPOIS = '2026-12-16T11:38:04.000Z';

describe('chegouAntesDaPergunta', () => {
  it('mensagem anterior à pergunta não é resposta', () => {
    expect(chegouAntesDaPergunta(ANTES, PERGUNTOU)).toBe(true);
  });
  it('mensagem depois da pergunta é resposta', () => {
    expect(chegouAntesDaPergunta(DEPOIS, PERGUNTOU)).toBe(false);
  });
  it('faltando uma das horas, ou inválida, vale como antes (é resposta)', () => {
    expect(chegouAntesDaPergunta(null, PERGUNTOU)).toBe(false);
    expect(chegouAntesDaPergunta(ANTES, undefined)).toBe(false);
    expect(chegouAntesDaPergunta('ontem', PERGUNTOU)).toBe(false);
    expect(chegouAntesDaPergunta(ANTES, 'xyz')).toBe(false);
  });
  it('a hora da pergunta é interna: começa com __ e não vai para o contato', () => {
    expect(VAR_PERGUNTOU_EM.startsWith('__')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Banco de mentira para o motor: uma sessão esperando resposta numa pergunta.
// ---------------------------------------------------------------------------
const IDS = {
  tenant: 'aaaaaaaa-0000-4000-8000-000000000001',
  instancia: 'aaaaaaaa-0000-4000-8000-000000000002',
  contato: 'aaaaaaaa-0000-4000-8000-000000000003',
  sessao: 'aaaaaaaa-0000-4000-8000-000000000004',
  bot: 'aaaaaaaa-0000-4000-8000-000000000005',
  pergunta: 'aaaaaaaa-0000-4000-8000-000000000006',
};

function montar(opcoes: { variaveis?: Record<string, string>; cartaoLigado?: boolean; contato?: Record<string, unknown> }) {
  const sessao = {
    id: IDS.sessao,
    chatbot_id: IDS.bot,
    contact_id: IDS.contato,
    tenant_id: IDS.tenant,
    whatsapp_instance_id: IDS.instancia,
    current_node_id: IDS.pergunta,
    variables: { [VAR_PERGUNTOU_EM]: PERGUNTOU, ...(opcoes.variaveis ?? {}) },
    status: 'active',
    awaiting_input: true,
    started_at: PERGUNTOU,
    ended_at: null,
    last_activity_at: PERGUNTOU,
  };
  const no = {
    id: IDS.pergunta,
    chatbot_id: IDS.bot,
    tenant_id: IDS.tenant,
    node_type: 'ask_question',
    position_x: 0,
    position_y: 0,
    data: { message: 'Como podemos te chamar?', save_to_variable: 'nome', validation: 'none' },
  };
  const contato: Record<string, unknown> = { name: null, phone: '5585999990201', name_source: 'telefone', ...(opcoes.contato ?? {}) };
  const settings = opcoes.cartaoLigado === false ? {} : { lead_name_enabled: true, lead_name_variable: 'nome' };

  const sessoes: Array<Record<string, unknown>> = [];
  const contatos: Array<Record<string, unknown>> = [];
  const mensagens: Array<Record<string, unknown>> = [];
  const logs: string[] = [];

  const from = (tabela: string) => {
    let gravacao: Record<string, unknown> | null = null;
    let insercao: Record<string, unknown> | null = null;
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'neq', 'is', 'in', 'lt', 'limit', 'order']) q[m] = () => q;
    q.update = (d: Record<string, unknown>) => ((gravacao = d), q);
    q.insert = (d: Record<string, unknown>) => ((insercao = d), q);
    const dados = () => {
      if (tabela === 'chatbot_sessions') return sessao;
      if (tabela === 'chatbot_nodes') return no;
      if (tabela === 'tenants') return { settings };
      if (tabela === 'contacts') return { ...contato };
      return null;
    };
    q.maybeSingle = async () => ({ data: dados(), error: null });
    q.single = async () => ({ data: dados(), error: null });
    q.then = (ok: (v: unknown) => unknown) => {
      if (gravacao) {
        if (tabela === 'chatbot_sessions') {
          sessoes.push(gravacao);
          Object.assign(sessao, gravacao);
        }
        if (tabela === 'contacts') {
          contatos.push(gravacao);
          Object.assign(contato, gravacao);
        }
      }
      if (insercao && tabela === 'messages') mensagens.push(insercao);
      const lista = tabela === 'chatbot_edges' ? [] : null;
      return Promise.resolve(ok({ data: lista, error: null }));
    };
    return q;
  };
  const logger = {
    info: (m: string) => logs.push(m),
    warn: (m: string) => logs.push(m),
    error: (m: string) => logs.push(m),
  };
  const ctx = {
    supabase: { from, rpc: from } as never,
    logger,
    // Provedor que não é Evolution: o envio falha no teste (sem rede), mas a
    // linha do bot é gravada e mostra o que ele disse.
    instance: { id: IDS.instancia, tenant_id: IDS.tenant, instance_key: 'x', provider: 'official' },
  };
  const responder = (message: string, recebida_em: string | null) =>
    processChatbotMessage(
      {
        tenant_id: IDS.tenant,
        whatsapp_instance_id: IDS.instancia,
        contact_id: IDS.contato,
        phone: '5585999990201',
        message,
        recebida_em,
      },
      ctx,
    );
  return { responder, sessao, contato, sessoes, contatos, mensagens, logs };
}

const textosDoBot = (mensagens: Array<Record<string, unknown>>) => mensagens.map((m) => m.content);

describe('o motor e a hora da mensagem', () => {
  it('"Pode enviar" que chegou antes da pergunta não vira nome; o bot continua esperando', async () => {
    const b = montar({});
    await b.responder('Pode enviar', ANTES);
    expect(b.sessoes).toEqual([]);
    expect(b.contatos).toEqual([]);
    expect(b.mensagens).toEqual([]);
    expect(b.sessao.awaiting_input).toBe(true);
    expect(b.logs).toContain('Message arrived before the question; not taken as the answer');
  });

  it('o nome que chega depois da pergunta é salvo', async () => {
    const b = montar({});
    await b.responder('Lia Marta', DEPOIS);
    expect(b.contato).toMatchObject({ name: 'Lia Marta', name_source: 'lead' });
    expect(b.sessao.variables).toMatchObject({ nome: 'Lia' });
  }, 20_000);

  it('sem a hora (webhook antigo), vale como antes', async () => {
    const b = montar({});
    await b.responder('Lia Marta', null);
    expect(b.contato).toMatchObject({ name: 'Lia Marta', name_source: 'lead' });
  }, 20_000);
});

describe('o nome que não é nome: o bot pede de novo uma vez', () => {
  it('primeira resposta que não é nome: pede de novo, continua esperando, nada salvo', async () => {
    const b = montar({});
    await b.responder('Preço tbm', DEPOIS);
    expect(textosDoBot(b.mensagens)).toEqual([PEDIR_O_NOME_DE_NOVO]);
    expect(b.sessao.awaiting_input).toBe(true);
    expect(b.sessao.current_node_id).toBe(IDS.pergunta);
    expect(b.contatos).toEqual([]);
    expect(b.sessao.variables).not.toHaveProperty('nome');
    // A pergunta repetida não muda a hora da pergunta.
    expect((b.sessao.variables as Record<string, string>)[VAR_PERGUNTOU_EM]).toBe(PERGUNTOU);
  }, 20_000);

  it('depois do pedido, o nome vale', async () => {
    const b = montar({ variaveis: { [`__nome_de_novo:${IDS.pergunta}`]: '1' } });
    await b.responder('Olá, sou a Ana', DEPOIS);
    expect(b.contato).toMatchObject({ name: 'Ana', name_source: 'lead' });
    expect(b.sessao.variables).toMatchObject({ nome: 'Ana' });
    expect(b.sessao.variables).not.toHaveProperty(`__nome_de_novo:${IDS.pergunta}`);
  }, 20_000);

  it('segunda resposta que não é nome: segue sem salvar e não pede de novo', async () => {
    const b = montar({ variaveis: { [`__nome_de_novo:${IDS.pergunta}`]: '1' } });
    await b.responder('Pode enviar', DEPOIS);
    expect(textosDoBot(b.mensagens)).not.toContain(PEDIR_O_NOME_DE_NOVO);
    expect(b.contatos).toEqual([]);
    expect(b.sessao.variables).toMatchObject({ nome: '' });
    expect(b.sessao.awaiting_input).toBe(false);
    expect(b.sessao.status).toBe('completed');
  }, 20_000);

  it('a ajuda do cartão cita a frase que o bot manda, palavra por palavra', () => {
    expect(FEATURE_HELP['page:automation-nome-do-lead']?.tips?.join(' ')).toContain(PEDIR_O_NOME_DE_NOVO);
  });

  it('com o cartão desligado, a resposta vai para a variável como antes, sem pedir de novo', async () => {
    const b = montar({ cartaoLigado: false });
    await b.responder('Preço tbm', DEPOIS);
    expect(textosDoBot(b.mensagens)).toEqual([]);
    expect(b.sessao.variables).toMatchObject({ nome: 'Preço tbm' });
    expect(b.contatos).toEqual([]);
  }, 20_000);
});

describe('a hora entra e sai', () => {
  it('a pergunta e o menu gravam a hora logo depois de enviar', () => {
    const s = fonte('_shared/chatbot-engine.ts');
    expect(s.split('[VAR_PERGUNTOU_EM]: new Date().toISOString()').length - 1).toBe(2);
  });

  it('os três webhooks mandam ao motor a hora em que receberam', () => {
    expect(fonte('evolution-webhook/index.ts')).toContain('new Date(startTime).toISOString()');
    expect(fonte('evolution-webhook/index.ts')).toContain('recebida_em: recebidaEm');
    for (const f of ['meta-webhook/index.ts', 'waha-webhook/index.ts']) {
      const s = fonte(f);
      // Anotada no começo do atendimento, antes de ler o corpo.
      expect(s.indexOf('const recebidaEm = new Date().toISOString()')).toBeLessThan(s.indexOf('req.method'));
      expect(s).toContain('recebida_em: recebidaEm');
    }
  });

  it('process-chatbot-message passa a hora ao motor', () => {
    expect(fonte('process-chatbot-message/index.ts')).toMatch(/recebida_em: typeof recebida_em === 'string'/);
  });
});

// ---------------------------------------------------------------------------
// A ação "Atualizar contato" › Nome das automações, em toda Loja.
// ---------------------------------------------------------------------------
function contatoDeMentira(contato: { name: string | null; phone: string; name_source: string | null }) {
  const gravacoes: Array<Record<string, unknown>> = [];
  const from = () => {
    let gravacao: Record<string, unknown> | null = null;
    const q: Record<string, unknown> = {};
    q.select = () => q;
    q.eq = () => q;
    q.update = (d: Record<string, unknown>) => ((gravacao = d), q);
    q.maybeSingle = async () => ({ data: { ...contato }, error: null });
    q.then = (ok: (v: unknown) => unknown) => {
      if (gravacao) {
        gravacoes.push(gravacao);
        Object.assign(contato, gravacao);
      }
      return Promise.resolve(ok({ data: null, error: null }));
    };
    return q;
  };
  const logger = { info: () => {}, error: () => {} };
  return { supabase: { from }, logger, contato, gravacoes };
}

describe('automação: Atualizar contato › Nome', () => {
  const fone = '5585999990201';

  it('a mensagem inteira do cliente não vira nome', async () => {
    const b = contatoDeMentira({ name: null, phone: fone, name_source: 'telefone' });
    const r = await gravarNomePorAutomacao(b.supabase, IDS.contato, 'Gostaria de saber o preço da sessão', b.logger);
    expect(r).toBe('nao_e_nome');
    expect(b.gravacoes).toEqual([]);
  });

  it('nome de verdade é gravado com a origem "lead", nunca "equipe"', async () => {
    const b = contatoDeMentira({ name: 'Perfil Ana', phone: fone, name_source: 'whatsapp' });
    const r = await gravarNomePorAutomacao(b.supabase, IDS.contato, 'meu nome é lia marta', b.logger);
    expect(r).toBe('gravado');
    expect(b.contato).toMatchObject({ name: 'Lia Marta', name_source: 'lead' });
  });

  it.each([
    ['equipe', 'Carla Souza'],
    ['lead', 'Ana'],
    [null, 'Cliente Antigo'],
  ])('nome salvo (origem %s) nunca é trocado', async (origem, nome) => {
    const b = contatoDeMentira({ name: nome, phone: fone, name_source: origem });
    const r = await gravarNomePorAutomacao(b.supabase, IDS.contato, 'Teodora', b.logger);
    expect(r).toBe('ja_tem_nome');
    expect(b.gravacoes).toEqual([]);
  });

  it('o automation-processor usa esta regra para o campo Nome', () => {
    const s = fonte('automation-processor/index.ts');
    expect(s).toContain("if (field === 'name') {");
    expect(s).toContain('gravarNomePorAutomacao(supabaseClient, contactId, rawValue, logger)');
    expect(s).not.toMatch(/\[\s*'name'\s*,\s*'email'/);
  });

  it('o bloco "Atualizar contato" › Nome do chatbot também', () => {
    const s = fonte('_shared/chatbot-engine.ts');
    expect(s).toContain("} else if (d.field === 'name') {");
    expect(s).not.toMatch(/\[\s*'name'\s*,\s*'email'/);
  });
});
