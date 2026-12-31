/**
 * Contato que nasce de mensagem mandada do celular (2026-12-31).
 *
 * Decisão do dono: a mensagem que a Loja manda do próprio celular para quem
 * ainda não é contato cria o contato e a conversa, mas TUDO o que hoje
 * acontece na primeira mensagem do cliente continua acontecendo na primeira
 * mensagem do cliente, inclusive o bot que cumprimenta gente nova.
 *
 * Lado do banco (contato aguardando, gatilhos, bot "Sem conversa humana
 * recente"): docs/teste_mensagens_ignoradas.sql. Aqui, o motor do chatbot com
 * a estrutura dos bots reais de hoje (dados inventados):
 *   - 3 bots com gatilho "Primeiro contato" (conta só mensagens RECEBIDAS);
 *   - 1 bot "Sem conversa humana recente" que começa com a Condição
 *     {primeiro_contato} é igual a "sim" → pede o nome / boas-vindas.
 */
import { describe, expect, it } from 'vitest';
import {
  CONDITION_FALSE_HANDLE,
  CONDITION_TRUE_HANDLE,
  evaluateCondition,
  evaluateTrigger,
  primeiroContato,
  resolveNextNodeId,
  type TriggerRow,
} from '../../../supabase/functions/_shared/chatbot-engine';

const TENANT = 'aaaaaaaa-0000-4000-8000-000000000001';
const CONTATO = 'aaaaaaaa-0000-4000-8000-000000000003';
const TELEFONE = '5585999990201';

type Linha = Record<string, unknown>;

/** Banco de mentira: aplica os filtros que o motor usa, inclusive metadata->>chave IS NULL. */
function bancoFalso(tabelas: Record<string, Linha[]>) {
  const valor = (linha: Linha, coluna: string): unknown => {
    const m = /^(\w+)->>(\w+)$/.exec(coluna);
    if (m) {
      const obj = linha[m[1] ?? ''] as Record<string, unknown> | null | undefined;
      const v = obj?.[m[2] ?? ''];
      return v === undefined || v === null ? null : String(v);
    }
    return linha[coluna];
  };
  return {
    from(tabela: string) {
      let linhas = [...(tabelas[tabela] ?? [])];
      let limite = Infinity;
      const q = {
        select: () => q,
        eq: (c: string, v: unknown) => { linhas = linhas.filter((l) => valor(l, c) === v); return q; },
        in: (c: string, vs: unknown[]) => { linhas = linhas.filter((l) => vs.includes(valor(l, c))); return q; },
        lt: (c: string, v: unknown) => { linhas = linhas.filter((l) => String(valor(l, c)) < String(v)); return q; },
        is: (c: string, v: unknown) => { linhas = linhas.filter((l) => valor(l, c) === v); return q; },
        limit: (n: number) => { limite = n; return q; },
        maybeSingle: () => Promise.resolve({ data: linhas[0] ?? null, error: null }),
        then: (ok: (r: { data: Linha[]; error: null }) => unknown) => ok({ data: linhas.slice(0, limite), error: null }),
      };
      return q;
    },
  };
}

const logger = { info: () => {}, warn: () => {}, error: () => {} };
const horasAtras = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

const contato = { id: CONTATO, tenant_id: TENANT, phone: TELEFONE };
const daLojaPeloCelular = (h: number) => ({
  id: `m-celular-${h}`, tenant_id: TENANT, contact_id: CONTATO, direction: 'outbound',
  created_at: horasAtras(h), metadata: { antes_do_cliente: true },
});

describe('primeiro_contato ignora o que a Loja mandou do celular antes de a pessoa escrever', () => {
  it('só mensagens antes_do_cliente: continua primeiro contato (pede o nome)', async () => {
    const banco = bancoFalso({ contacts: [contato], messages: [daLojaPeloCelular(3), daLojaPeloCelular(30)] });
    expect(await primeiroContato(banco as never, TENANT, CONTATO, logger as never)).toBe('sim');
  });

  it('mensagem recuperada depois com a data original também não conta', async () => {
    const recuperada = { ...daLojaPeloCelular(5), metadata: { recuperada: true } };
    const banco = bancoFalso({ contacts: [contato], messages: [recuperada] });
    expect(await primeiroContato(banco as never, TENANT, CONTATO, logger as never)).toBe('sim');
  });

  it('conversa de verdade antes (qualquer lado): é quem volta (boas-vindas)', async () => {
    const comum = { id: 'm-comum', tenant_id: TENANT, contact_id: CONTATO, direction: 'outbound', created_at: horasAtras(2), metadata: null };
    const banco = bancoFalso({ contacts: [contato], messages: [daLojaPeloCelular(3), comum] });
    expect(await primeiroContato(banco as never, TENANT, CONTATO, logger as never)).toBe('nao');
  });

  it('metadata de outra coisa (agente de IA, evolution) continua contando', async () => {
    const outra = { id: 'm-outra', tenant_id: TENANT, contact_id: CONTATO, direction: 'inbound', created_at: horasAtras(4), metadata: { evolution: { fromMe: false } } };
    const banco = bancoFalso({ contacts: [contato], messages: [outra] });
    expect(await primeiroContato(banco as never, TENANT, CONTATO, logger as never)).toBe('nao');
  });
});

describe('os bots reais de hoje, com a mensagem do celular antes da primeira do cliente', () => {
  const gatilho = (tipo: string): TriggerRow => ({
    id: 'aaaaaaaa-0000-4000-8000-000000000010',
    chatbot_id: 'aaaaaaaa-0000-4000-8000-000000000011',
    trigger_type: tipo,
    trigger_value: {},
    is_active: true,
  });

  it('"Primeiro contato" conta só recebidas: a do celular não impede o bot', () => {
    // O motor conta as recebidas da pessoa (só a atual): 1 linha → 0 anteriores.
    const recebidas = 1;
    const priorInboundCount = Math.max(0, recebidas - 1);
    expect(evaluateTrigger(gatilho('first_contact'), { message: 'oi', contactId: CONTATO, priorInboundCount })).toBe(true);
  });

  it('"Sem conversa humana recente" + Condição {primeiro_contato}: vai para "pede o nome"', async () => {
    // A função do banco já não conta antes_do_cliente como pessoa (suíte SQL CC3).
    expect(evaluateTrigger(gatilho('no_recent_human'), {
      message: 'oi', contactId: CONTATO, priorInboundCount: 0, semConversaHumanaRecente: true,
    })).toBe(true);
    const banco = bancoFalso({ contacts: [contato], messages: [daLojaPeloCelular(2)] });
    const valor = await primeiroContato(banco as never, TENANT, CONTATO, logger as never);
    const arestas = [
      { id: 'e1', chatbot_id: 'b', source_node_id: 'cond', target_node_id: 'pede-nome', source_handle: CONDITION_TRUE_HANDLE },
      { id: 'e2', chatbot_id: 'b', source_node_id: 'cond', target_node_id: 'boas-vindas', source_handle: CONDITION_FALSE_HANDLE },
    ];
    const ok = evaluateCondition('equals', valor, 'sim');
    expect(resolveNextNodeId(arestas as never, 'cond', ok ? CONDITION_TRUE_HANDLE : CONDITION_FALSE_HANDLE)).toBe('pede-nome');
  });
});
