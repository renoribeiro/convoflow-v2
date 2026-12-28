/**
 * Motor do chatbot e webhooks: o que muda em 2026-12 (feat/automacao-chatbot).
 *
 *  - pergunta repetida e menu repetido trocam {nome} etc. como no primeiro envio;
 *  - a condição lê também as variáveis do sistema (name, first_name, phone...);
 *  - sessão cujo bloco foi apagado é encerrada e a mensagem segue pelos gatilhos;
 *  - pedido para parar ("parar", "sair"...) não abre bot e encerra o que estiver
 *    aberto, sem enviar nada; a lista é uma só para os três webhooks;
 *  - a mesma entrega repetida (mesmo id do provedor) roda o motor uma vez só, e
 *    mensagem de texto igual com id diferente nunca é descartada;
 *  - envio que falhou é gravado 'failed', nunca 'sent', para todo provedor.
 *
 * Lado servidor: _shared/chatbot-engine.ts, _shared/pedido-para-parar.ts,
 * _shared/entrega-repetida.ts e os webhooks (evolution, waha, meta).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  PALAVRAS_PARA_PARAR,
  ehPedidoParaParar,
} from '../../../supabase/functions/_shared/pedido-para-parar';
import { ehEntregaRepetida } from '../../../supabase/functions/_shared/entrega-repetida';
import {
  processChatbotMessage,
  resultadoDoEnvio,
  valorDaVariavelDaCondicao,
} from '../../../supabase/functions/_shared/chatbot-engine';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const fonte = (arquivo: string) =>
  fs.readFileSync(path.join(RAIZ, 'supabase', 'functions', arquivo), 'utf8');

// ---------------------------------------------------------------------------
// Pedido para parar: a lista dos três webhooks, num lugar só
// ---------------------------------------------------------------------------
describe('ehPedidoParaParar', () => {
  it.each(['parar', 'Pare', 'SAIR!', ' Cancelar ', 'cancelar inscrição', 'Descadastrar', 'STOP', 'unsubscribe', 'não quero receber', 'Remover.'])(
    'reconhece "%s"',
    (texto) => expect(ehPedidoParaParar(texto)).toBe(true),
  );
  it.each(['', '   ', 'oi', 'quero parar de receber', 'não pare', 'preciso sair às 10h', '[Imagem]'])(
    'não confunde "%s" com pedido',
    (texto) => expect(ehPedidoParaParar(texto)).toBe(false),
  );
  it('mantém as mesmas palavras de antes', () => {
    expect([...PALAVRAS_PARA_PARAR].sort()).toEqual(
      ['cancelar', 'cancelar inscricao', 'descadastrar', 'nao quero receber', 'pare', 'parar', 'remover', 'sair', 'stop', 'unsubscribe'].sort(),
    );
  });
  it('os três webhooks usam a lista única e não guardam lista própria', () => {
    for (const w of ['evolution-webhook', 'waha-webhook', 'meta-webhook']) {
      const src = fonte(`${w}/index.ts`);
      expect(src, w).toContain('pedido-para-parar.ts');
      expect(src, w).not.toContain('OPT_OUT_KEYWORDS');
    }
  });
});

// ---------------------------------------------------------------------------
// Entrega repetida: só pelo id do provedor
// ---------------------------------------------------------------------------
const ERRO_DO_INDICE = {
  code: '23505',
  message: 'duplicate key value violates unique constraint "idx_messages_evolution_message_id_unique"',
  details: 'Key (evolution_message_id)=(FAKE3EB0AAAA) already exists.',
};

describe('ehEntregaRepetida', () => {
  it('23505 do índice do id do provedor, com id, é entrega repetida', () => {
    expect(ehEntregaRepetida(ERRO_DO_INDICE, 'FAKE3EB0AAAA')).toBe(true);
  });
  it('sem id do provedor nunca é repetida (processa normal)', () => {
    expect(ehEntregaRepetida(ERRO_DO_INDICE, null)).toBe(false);
    expect(ehEntregaRepetida(ERRO_DO_INDICE, '')).toBe(false);
    expect(ehEntregaRepetida(ERRO_DO_INDICE, undefined)).toBe(false);
  });
  it('outro erro, ou outro índice único, segue o caminho de sempre', () => {
    expect(ehEntregaRepetida(null, 'FAKE3EB0AAAA')).toBe(false);
    expect(ehEntregaRepetida({ code: '42501', message: 'permission denied' }, 'FAKE3EB0AAAA')).toBe(false);
    expect(ehEntregaRepetida({ code: 'P0001', message: 'WhatsApp instance not found' }, 'FAKE3EB0AAAA')).toBe(false);
    expect(
      ehEntregaRepetida({ code: '23505', message: 'duplicate key value violates unique constraint "contacts_phone_key"' }, 'FAKE3EB0AAAA'),
    ).toBe(false);
  });
  it('mensagem igual com id diferente é processada; só o mesmo id é descartado', () => {
    // Faz o papel do índice único idx_messages_evolution_message_id_unique.
    const vistos = new Set<string>();
    const gravar = (id: string) => {
      if (vistos.has(id)) return ERRO_DO_INDICE;
      vistos.add(id);
      return null;
    };
    const texto = 'Oi, quero saber o preço';
    const entregas = [
      { id: 'FAKE3EB0AAAA', texto },
      { id: 'FAKE3EB0AAAA', texto }, // a mesma entrega de novo
      { id: 'FAKE3EB0BBBB', texto }, // o cliente escreveu igual, outra mensagem
    ];
    const rodouMotor = entregas.map((e) => !ehEntregaRepetida(gravar(e.id), e.id));
    expect(rodouMotor).toEqual([true, false, true]);
  });
  it('evolution e waha páram na entrega repetida; ninguém compara texto', () => {
    const evo = fonte('evolution-webhook/index.ts');
    expect(evo).toContain('ehEntregaRepetida(');
    const waha = fonte('waha-webhook/index.ts');
    expect(waha).toContain('ehEntregaRepetida(');
    // O descarte é só pelo id: do descarte até o motor, ninguém consulta messages
    // por conteúdo (o .eq('content') do eco do bot, no Evolution, é de outra via).
    for (const src of [evo, waha]) {
      const trecho = src.slice(src.indexOf('ehEntregaRepetida('), src.indexOf('invokeChatbotEngine({'));
      expect(trecho.length).toBeGreaterThan(0);
      expect(trecho).not.toMatch(/\.eq\(\s*['"]content['"]/);
    }
  });
});

// ---------------------------------------------------------------------------
// Banco de mentira em memória para o motor
// ---------------------------------------------------------------------------
type Linha = Record<string, any>;
const ID = (n: number) => `aaaaaaaa-0000-4000-8000-${String(n).padStart(12, '0')}`;
const IDS = {
  tenant: ID(1), instancia: ID(2), contato: ID(3), sessao: ID(4), bot: ID(5),
  pergunta: ID(6), inicio: ID(7), condicao: ID(8), sim: ID(9), nao: ID(10),
};

function banco(tabelas: Record<string, Linha[]>) {
  let serie = 100;
  const from = (tabela: string) => {
    const filtros: Array<[string, unknown]> = [];
    let patch: Linha | null = null;
    let nova: Linha | null = null;
    let erro: unknown = null;
    const q: Record<string, unknown> = {};
    q.select = () => q;
    q.eq = (c: string, v: unknown) => (filtros.push([c, v]), q);
    for (const m of ['neq', 'is', 'in', 'lt', 'gt', 'gte', 'lte', 'order', 'limit']) q[m] = () => q;
    q.update = (d: Linha) => ((patch = d), q);
    q.insert = (d: Linha) => ((nova = d), q);
    const linhas = () => (tabelas[tabela] ??= []).filter((r) => filtros.every(([c, v]) => r[c] === v));
    const executar = (): Linha[] => {
      if (nova) {
        const lista = (tabelas[tabela] ??= []);
        // Faz o papel de uq_chatbot_active_session (contato, número) WHERE status = 'active'.
        if (
          tabela === 'chatbot_sessions' && nova.status === 'active' &&
          lista.some((s) => s.status === 'active' && s.contact_id === nova!.contact_id && s.whatsapp_instance_id === nova!.whatsapp_instance_id)
        ) {
          erro = { code: '23505', message: 'duplicate key value violates unique constraint "uq_chatbot_active_session"' };
          return [];
        }
        const linha = { id: ID(serie++), ...nova };
        lista.push(linha);
        return [linha];
      }
      if (patch) {
        const alvo = linhas();
        alvo.forEach((r) => Object.assign(r, patch));
        return alvo;
      }
      return linhas();
    };
    q.maybeSingle = async () => {
      const r = executar();
      return { data: r[0] ?? null, error: erro };
    };
    q.single = q.maybeSingle;
    q.then = (ok: (v: unknown) => unknown) => {
      const r = executar();
      return Promise.resolve(ok({ data: r, error: erro }));
    };
    return q;
  };
  return { from, rpc: () => ({ then: (ok: (v: unknown) => unknown) => Promise.resolve(ok({ data: null, error: null })) }) };
}

const PERGUNTOU = '2026-12-16T11:37:50.300Z';

function cenario(opcoes: {
  sessao?: Partial<Linha> | null;
  nos?: Linha[];
  arestas?: Linha[];
  gatilhos?: Linha[];
  mensagemDoBot?: boolean;
  contato?: Linha;
} = {}) {
  const sessao = opcoes.sessao === null
    ? null
    : {
        id: IDS.sessao, chatbot_id: IDS.bot, contact_id: IDS.contato, tenant_id: IDS.tenant,
        whatsapp_instance_id: IDS.instancia, current_node_id: IDS.pergunta,
        variables: { __perguntou_em: PERGUNTOU }, status: 'active', awaiting_input: true,
        started_at: PERGUNTOU, ended_at: null, last_activity_at: PERGUNTOU,
        ...(opcoes.sessao ?? {}),
      };
  const tabelas: Record<string, Linha[]> = {
    chatbot_sessions: sessao ? [sessao] : [],
    chatbot_nodes: opcoes.nos ?? [],
    chatbot_edges: opcoes.arestas ?? [],
    chatbots: [{ id: IDS.bot, tenant_id: IDS.tenant, whatsapp_instance_id: null, is_active: true, is_published: true, builder_version: 2, priority: 0 }],
    chatbot_triggers: opcoes.gatilhos ?? [],
    tenants: [{ id: IDS.tenant, settings: {} }],
    contacts: [{ id: IDS.contato, name: 'Maria Souza', current_stage_id: null, custom_fields: {}, ...(opcoes.contato ?? {}) }],
    messages: [{ id: ID(50), contact_id: IDS.contato, tenant_id: IDS.tenant, direction: 'inbound' }],
  };
  const logs: string[] = [];
  const ctx = {
    supabase: banco(tabelas) as never,
    logger: { info: (m: string) => logs.push(m), warn: (m: string) => logs.push(m), error: (m: string) => logs.push(m) },
    // Provedor que não é Evolution: no teste o envio falha (sem rede); a linha do bot é gravada.
    instance: { id: IDS.instancia, tenant_id: IDS.tenant, instance_key: 'x', provider: 'official' },
  };
  const responder = (message: string, extra: Record<string, unknown> = {}) =>
    processChatbotMessage(
      {
        tenant_id: IDS.tenant, whatsapp_instance_id: IDS.instancia, contact_id: IDS.contato,
        phone: '5585999990201', message, recebida_em: '2026-12-16T11:38:04.000Z', ...extra,
      },
      ctx,
    );
  const doBot = () => tabelas.messages!.filter((m) => m.is_from_bot === true);
  return { responder, tabelas, doBot, sessaoOriginal: tabelas.chatbot_sessions![0], logs };
}

const noPergunta = (data: Linha): Linha => ({
  id: IDS.pergunta, chatbot_id: IDS.bot, tenant_id: IDS.tenant, node_type: 'ask_question',
  position_x: 0, position_y: 0, data,
});
const gatilho = (tipo: string, valor: Record<string, unknown>): Linha => ({
  id: ID(60), chatbot_id: IDS.bot, trigger_type: tipo, trigger_value: valor, is_active: true,
});

// ---------------------------------------------------------------------------
// 1. Variáveis na pergunta e no menu repetidos
// ---------------------------------------------------------------------------
describe('pergunta repetida troca as variáveis', () => {
  it('resposta inválida reenvia a pergunta sem chaves e com o primeiro nome', async () => {
    const c = cenario({
      nos: [noPergunta({ message: 'Oi {first_name}, qual é o seu e-mail?', validation: 'email', save_to_variable: 'email' })],
    });
    await c.responder('isto não é e-mail');
    const textos = c.doBot().map((m) => String(m.content));
    expect(textos).toHaveLength(1);
    expect(textos[0]).toContain('Oi Maria, qual é o seu e-mail?');
    expect(textos[0]).not.toMatch(/\{/);
    expect(textos[0]).toContain('Resposta inválida');
  });

  it('menu reenviado depois de escolha inválida também troca as variáveis', async () => {
    const c = cenario({
      nos: [{
        id: IDS.pergunta, chatbot_id: IDS.bot, tenant_id: IDS.tenant, node_type: 'show_options', position_x: 0, position_y: 0,
        data: { message: 'Olá {first_name}, escolha:', options: [{ id: 'a', label: 'Vendas', value: 'vendas' }, { id: 'b', label: 'Suporte', value: 'suporte' }] },
      }],
    });
    await c.responder('nenhuma das duas');
    const textos = c.doBot().map((m) => String(m.content));
    expect(textos).toHaveLength(1);
    expect(textos[0]).toContain('Olá Maria, escolha:');
    expect(textos[0]).not.toMatch(/\{/);
  });
});

// ---------------------------------------------------------------------------
// 2. Condição lê as variáveis do sistema
// ---------------------------------------------------------------------------
describe('condição e variáveis do sistema', () => {
  it('valorDaVariavelDaCondicao: sessão primeiro, depois o sistema, senão vazio', () => {
    const sistema = { name: 'Maria Souza', first_name: 'Maria', phone: '5585999990201', incoming_message: 'oi' };
    expect(valorDaVariavelDaCondicao('first_name', {}, sistema)).toBe('Maria');
    expect(valorDaVariavelDaCondicao('incoming_message', {}, sistema)).toBe('oi');
    expect(valorDaVariavelDaCondicao('name', { name: 'Digitado' }, sistema)).toBe('Digitado');
    expect(valorDaVariavelDaCondicao('cidade', { cidade: 'Fortaleza' }, sistema)).toBe('Fortaleza');
    expect(valorDaVariavelDaCondicao('cidade', {}, sistema)).toBeNull();
    expect(valorDaVariavelDaCondicao(undefined, {}, sistema)).toBeNull();
  });

  it('no fluxo, "Primeiro nome é Maria" segue pelo ramo verdadeiro', async () => {
    const no = (id: string, tipo: string, data: Linha): Linha => ({
      id, chatbot_id: IDS.bot, tenant_id: IDS.tenant, node_type: tipo, position_x: 0, position_y: 0, data,
    });
    const aresta = (de: string, para: string, handle: string): Linha => ({
      id: ID(70 + Math.floor(Math.random() * 1e6)), chatbot_id: IDS.bot, source_node_id: de, target_node_id: para, source_handle: handle,
    });
    const c = cenario({
      nos: [
        noPergunta({ message: 'Como posso ajudar?', validation: 'none', save_to_variable: 'assunto' }),
        no(IDS.condicao, 'condition', { variable: 'first_name', operator: 'equals', value: 'Maria' }),
        no(IDS.sim, 'send_text', { message: 'RAMO SIM' }),
        no(IDS.nao, 'send_text', { message: 'RAMO NAO' }),
      ],
      arestas: [
        aresta(IDS.pergunta, IDS.condicao, 'default'),
        aresta(IDS.condicao, IDS.sim, 'true'),
        aresta(IDS.condicao, IDS.nao, 'false'),
      ],
    });
    await c.responder('quero um orçamento');
    expect(c.doBot().map((m) => m.content)).toEqual(['RAMO SIM']);
  });
});

// ---------------------------------------------------------------------------
// 3. Sessão cujo bloco foi apagado
// ---------------------------------------------------------------------------
describe('sessão cujo bloco foi apagado', () => {
  const inicio: Linha = { id: IDS.inicio, chatbot_id: IDS.bot, tenant_id: IDS.tenant, node_type: 'start', position_x: 0, position_y: 0, data: {} };
  const ola: Linha = { id: IDS.sim, chatbot_id: IDS.bot, tenant_id: IDS.tenant, node_type: 'send_text', position_x: 0, position_y: 0, data: { message: 'Bem-vindo de volta' } };
  const ligacao: Linha = { id: ID(80), chatbot_id: IDS.bot, source_node_id: IDS.inicio, target_node_id: IDS.sim, source_handle: 'default' };

  it('é encerrada com o motivo e a mensagem segue pelos gatilhos', async () => {
    const c = cenario({
      sessao: { current_node_id: null },
      nos: [inicio, ola],
      arestas: [ligacao],
      gatilhos: [gatilho('keyword', { keywords: ['oi'] })],
    });
    const r = await c.responder('oi');
    expect(c.sessaoOriginal!.status).toBe('abandoned');
    expect(c.sessaoOriginal!.awaiting_input).toBe(false);
    expect(c.sessaoOriginal!.ended_at).toBeTruthy();
    expect(c.sessaoOriginal!.variables.__fim).toBe('bloco_apagado');
    expect(c.tabelas.chatbot_sessions).toHaveLength(2);
    expect(c.tabelas.chatbot_sessions![1]!.status).not.toBe('abandoned');
    expect(c.doBot().map((m) => m.content)).toEqual(['Bem-vindo de volta']);
    expect(r.reason).toBe('trigger:keyword');
  });

  it('sem gatilho que case, só encerra: a sessão não fica presa', async () => {
    const c = cenario({ sessao: { current_node_id: null }, nos: [inicio], gatilhos: [gatilho('keyword', { keywords: ['orcamento'] })] });
    const r = await c.responder('bom dia');
    expect(c.sessaoOriginal!.status).toBe('abandoned');
    expect(r.acted).toBe(false);
    expect(c.doBot()).toHaveLength(0);
  });

  it('sessão com bloco existente e esperando continua como antes', async () => {
    const c = cenario({ nos: [noPergunta({ message: 'Seu e-mail?', validation: 'email' })] });
    const r = await c.responder('nao e email');
    expect(c.sessaoOriginal!.status).toBe('active');
    expect(r.reason).toBe('existing_session');
  });
});

// ---------------------------------------------------------------------------
// 4. Pedido para parar não abre bot e encerra o que estiver aberto
// ---------------------------------------------------------------------------
describe('pedido para parar no motor', () => {
  const inicio: Linha = { id: IDS.inicio, chatbot_id: IDS.bot, tenant_id: IDS.tenant, node_type: 'start', position_x: 0, position_y: 0, data: {} };
  const ola: Linha = { id: IDS.sim, chatbot_id: IDS.bot, tenant_id: IDS.tenant, node_type: 'send_text', position_x: 0, position_y: 0, data: { message: 'Olá!' } };
  const ligacao: Linha = { id: ID(80), chatbot_id: IDS.bot, source_node_id: IDS.inicio, target_node_id: IDS.sim, source_handle: 'default' };
  const gatilhos = [gatilho('keyword', { keywords: ['oi', 'parar'] })];

  it('sem sessão: a mensagem que pede para parar não inicia bot, mesmo casando o gatilho', async () => {
    const c = cenario({ sessao: null, nos: [inicio, ola], arestas: [ligacao], gatilhos });
    const r = await c.responder('Parar');
    expect(c.tabelas.chatbot_sessions).toHaveLength(0);
    expect(c.doBot()).toHaveLength(0);
    expect(r.reason).toBe('pedido_para_parar');
  });

  it('com sessão aberta: encerra sem enviar nada e registra o motivo', async () => {
    const c = cenario({ nos: [noPergunta({ message: 'Seu e-mail?', validation: 'email' })], gatilhos });
    await c.responder('sair');
    expect(c.sessaoOriginal!.status).toBe('abandoned');
    expect(c.sessaoOriginal!.awaiting_input).toBe(false);
    expect(c.sessaoOriginal!.ended_at).toBeTruthy();
    expect(c.sessaoOriginal!.variables.__fim).toBe('pediu_para_parar');
    expect(c.doBot()).toHaveLength(0);
  });

  it('a pessoa que pediu para parar e volta a escrever por conta própria é atendida', async () => {
    const c = cenario({ sessao: null, nos: [inicio, ola], arestas: [ligacao], gatilhos });
    await c.responder('oi');
    expect(c.doBot().map((m) => m.content)).toEqual(['Olá!']);
  });

  it('o pedido do webhook manda: pedido_para_parar=false (ex.: legenda de foto) não é pedido', async () => {
    const c = cenario({ sessao: null, nos: [inicio, ola], arestas: [ligacao], gatilhos });
    await c.responder('parar', { pedido_para_parar: false });
    expect(c.doBot().map((m) => m.content)).toEqual(['Olá!']);
  });

  it('o pedido do webhook manda também no sentido contrário', async () => {
    const c = cenario({ sessao: null, nos: [inicio, ola], arestas: [ligacao], gatilhos });
    const r = await c.responder('oi', { pedido_para_parar: true });
    expect(r.reason).toBe('pedido_para_parar');
    expect(c.doBot()).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 5. Envio que falhou é 'failed'
// ---------------------------------------------------------------------------
describe('resultadoDoEnvio', () => {
  it('saiu: sent, sem motivo', () => {
    expect(resultadoDoEnvio(true)).toEqual({ status: 'sent' });
  });
  it('não saiu: failed, com o motivo curto e sem chave', () => {
    const r = resultadoDoEnvio(false, new Error('HTTP 401 Bearer EAAGFAKEFAKEFAKEFAKEFAKEFAKEFAKE1234 expirou'));
    expect(r.status).toBe('failed');
    expect(r.error_message).toContain('401');
    expect(r.error_message).not.toContain('EAAGFAKE');
    expect((r.error_message ?? '').length).toBeLessThanOrEqual(300);
  });
  it('não saiu e sem erro conhecido: failed mesmo assim', () => {
    expect(resultadoDoEnvio(false).status).toBe('failed');
  });
});

describe('envio do bot que falha (Meta, WAHA)', () => {
  it('a linha do bot fica failed, com motivo, nunca sent', async () => {
    const c = cenario({ nos: [noPergunta({ message: 'Seu e-mail?', validation: 'email' })] });
    await c.responder('nao e email');
    const linhas = c.doBot();
    expect(linhas).toHaveLength(1);
    expect(linhas[0]!.status).toBe('failed');
    expect(typeof linhas[0]!.error_message).toBe('string');
    expect(String(linhas[0]!.error_message).length).toBeGreaterThan(0);
  });
});
