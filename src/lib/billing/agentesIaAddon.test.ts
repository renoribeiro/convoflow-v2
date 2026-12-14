/**
 * Cobrança dos Agentes de IA (supabase/functions/_shared/agentes-ia-addon.ts):
 * o preço salvo pelo superadmin, o complemento na assinatura, o gasto repassado
 * na fatura, o que o stripe-webhook grava e o texto da nota fiscal.
 *
 * O "Stripe" é um simulador em memória. A prova no modo de teste do Stripe de
 * verdade é scripts/agentes-ia/stripe-teste.ts.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  agentesIaNoWebhook,
  contaDoPedido,
  descricaoDoUso,
  lancarUsos,
  MSG_CANCELANDO,
  MSG_DESLIGADO,
  MSG_PAGAMENTO_PENDENTE,
  MSG_SEM_ASSINATURA,
  MSG_SEM_PRECO,
  MSG_TESTE_GRATIS,
  mudarComplemento,
  periodoDoUso,
  precoValido,
  salvarPrecoNoStripe,
  usosDasLinhas,
  type Caller,
  type ContaDaIa,
  type UsoPatch,
  type UsoPendente,
} from '../../../supabase/functions/_shared/agentes-ia-addon';
import { invoicePeriod } from '../../../supabase/functions/_shared/billing-charges';
import { MSG_EM_ATRASO } from '../../../supabase/functions/_shared/boleto';
import { descricaoDoServico, resumoDaFatura } from '../../../supabase/functions/_shared/nfse/descricao';

const CONTA = 'aaaaaaaa-0000-4000-8000-000000000001';
const OUTRA = 'aaaaaaaa-0000-4000-8000-000000000002';
const USO = 'bbbbbbbb-0000-4000-8000-000000000001';
const SUB = 'sub_FAKEconta';
const CLIENTE = 'cus_FAKEconta';
const PRODUTO = 'prod_FAKEia';
const PRECO = 'price_FAKEia';
const PRODUTO_USO = 'prod_FAKEuso';
const FIM = Date.parse('2026-12-20T00:00:00Z') / 1000;
const AGORA = new Date('2026-12-09T12:00:00Z');

type Coisa = Record<string, unknown>;
const naoTem = () => Object.assign(new Error('nao existe'), { code: 'resource_missing' });

function stripeFalso(sub: Coisa = {}) {
  let seq = 0;
  const assinatura = {
    id: SUB, status: 'active', customer: CLIENTE, cancel_at_period_end: false,
    metadata: { tenant_id: CONTA }, current_period_end: FIM,
    items: { data: [{ id: 'si_plano', quantity: 1, price: { id: 'price_FAKEplano', product: 'prod_FAKEplano' } }] as Coisa[] },
    ...sub,
  };
  const produtos: Coisa[] = [];
  const precos: Coisa[] = [];
  const avulsos: Coisa[] = [];
  const ops: string[] = [];
  return {
    assinatura, produtos, precos, avulsos, ops,
    products: {
      retrieve: async (id: string) => produtos.find((p) => p.id === id) ?? Promise.reject(naoTem()),
      list: async () => ({ data: produtos.filter((p) => p.active), has_more: false }),
      create: async (p: Coisa) => { const n = { id: `prod_FAKE${++seq}`, active: true, ...p }; produtos.push(n); return n; },
      update: async (id: string, p: Coisa) => Object.assign(produtos.find((x) => x.id === id) as Coisa, p),
    },
    prices: {
      retrieve: async (id: string) => precos.find((p) => p.id === id) ?? Promise.reject(naoTem()),
      list: async ({ product }: { product: string }) => ({ data: precos.filter((p) => p.product === product && p.active) }),
      create: async (p: Coisa) => { const n = { id: `price_FAKE${++seq}`, active: true, ...p }; precos.push(n); return n; },
      update: async (id: string, p: Coisa) => {
        const x = precos.find((y) => y.id === id);
        if (!x) throw naoTem();
        return Object.assign(x, p);
      },
    },
    subscriptions: {
      retrieve: async (id: string) => {
        if (id !== assinatura.id) throw naoTem();
        return JSON.parse(JSON.stringify(assinatura));
      },
    },
    subscriptionItems: {
      create: async (p: { price: string; proration_behavior: string }) => {
        ops.push(`create ${p.proration_behavior}`);
        assinatura.items.data.push({ id: `si_ia${++seq}`, quantity: 1, price: { id: p.price, product: PRODUTO } });
      },
      del: async (id: string, p: { proration_behavior: string }) => {
        ops.push(`delete ${p.proration_behavior}`);
        assinatura.items.data = assinatura.items.data.filter((i) => i.id !== id);
      },
    },
    invoiceItems: {
      list: async ({ customer }: { customer: string }) => ({ data: avulsos.filter((i) => i.customer === customer), has_more: false }),
      create: async (p: Coisa, o: { idempotencyKey: string }) => {
        const n = { id: `ii_FAKE${++seq}`, chave: o.idempotencyKey, ...p };
        avulsos.push(n);
        return n;
      },
    },
  };
}

const vazio = { stripe_produto_id: null, stripe_preco_id: null, stripe_produto_uso_id: null };

describe('o preço, que o superadmin salva', () => {
  it('o que vale como preço', () => {
    expect([9700, 100, 10_000_000].map(precoValido)).toEqual([9700, 100, 10_000_000]);
    expect(precoValido(null)).toBeNull();
    for (const v of [0, 99, 97.5, -1, '9700', undefined, 10_000_001, Number.NaN]) expect(precoValido(v)).toBeUndefined();
  });

  it('cria os dois produtos e o preço mensal em reais; salvar de novo não cria nada', async () => {
    const s = stripeFalso();
    const ids = await salvarPrecoNoStripe(s, vazio, 9700);
    expect(s.produtos.map((p) => p.name)).toEqual(['Agentes de IA', 'Uso do Agente de IA']);
    expect(s.precos).toHaveLength(1);
    expect(s.precos[0]).toMatchObject({ product: ids.stripe_produto_id, currency: 'brl', unit_amount: 9700, recurring: { interval: 'month' } });
    expect(await salvarPrecoNoStripe(s, ids, 9700)).toEqual(ids);
    // O banco perdeu os ids (ou o servidor caiu no meio): acha pelo metadata.
    expect(await salvarPrecoNoStripe(s, vazio, 9700)).toEqual(ids);
    expect([s.produtos.length, s.precos.length]).toEqual([2, 1]);
  });

  it('preço novo: mesmo produto, o antigo sai de venda', async () => {
    const s = stripeFalso();
    const a = await salvarPrecoNoStripe(s, vazio, 9700);
    const b = await salvarPrecoNoStripe(s, a, 12900);
    expect(b.stripe_produto_id).toBe(a.stripe_produto_id);
    expect(s.precos.map((p) => [p.unit_amount, p.active])).toEqual([[9700, false], [12900, true]]);
  });

  it('tirar o preço guarda o produto: quem já tem continua reconhecido', async () => {
    const s = stripeFalso();
    const a = await salvarPrecoNoStripe(s, vazio, 9700);
    expect(await salvarPrecoNoStripe(s, a, null)).toEqual({ ...a, stripe_preco_id: null });
    expect(s.precos[0]?.active).toBe(false);
    expect(await salvarPrecoNoStripe(stripeFalso(), vazio, null)).toEqual(vazio);
  });
});

describe('de quem é a Conta que muda', () => {
  const pessoa = (role: string, tenant_id: string | null = CONTA, status = 'active'): Caller => ({ role, tenant_id, status, capabilities: null });

  it('superadmin escolhe qualquer Conta, com a chave desligada', () => {
    expect(contaDoPedido(pessoa('superadmin', null), OUTRA, false)).toBe(OUTRA);
    expect(() => contaDoPedido(pessoa('superadmin', null), undefined, false)).toThrow('Escolha a Conta.');
    expect(() => contaDoPedido(pessoa('superadmin', null, 'suspended'), OUTRA, true)).toThrow('não está ativa');
  });

  it('Gerente só a própria, e só com a chave ligada', () => {
    expect(contaDoPedido(pessoa('gerente'), undefined, true)).toBe(CONTA);
    expect(() => contaDoPedido(pessoa('gerente'), OUTRA, true)).toThrow('Sem permissão.');
    expect(() => contaDoPedido(pessoa('gerente'), undefined, false)).toThrow(MSG_DESLIGADO);
  });

  it('Gestor e Atendente não', () => {
    for (const r of ['gestor', 'atendente', 'qualquer']) expect(() => contaDoPedido(pessoa(r), undefined, true)).toThrow('Só o Gerente');
  });
});

function cenario(extra: { conta?: Partial<ContaDaIa>; sub?: Coisa; precoId?: string | null } = {}) {
  const stripe = stripeFalso(extra.sub);
  stripe.precos.push({ id: PRECO, product: PRODUTO, active: true, unit_amount: 9700 });
  const banco = { cobrado: false, ate: null as string | null };
  let agora = AGORA;
  const deps = {
    stripe,
    produtoId: PRODUTO,
    precoId: extra.precoId === undefined ? PRECO : extra.precoId,
    loadConta: async (id: string) =>
      id === CONTA ? { id: CONTA, kind: 'account', subscription_id: SUB, subscription_status: 'active', ate: banco.ate, ...extra.conta } : null,
    saveConta: async (_id: string, p: { cobrado: boolean; ate?: string | null }) => { Object.assign(banco, p); },
    now: () => agora,
  };
  return { stripe, banco, deps, dia: (d: string) => { agora = new Date(d); } };
}

describe('ligar e desligar numa Conta que paga', () => {
  it('o ciclo: liga com proporcional, desliga sem crédito, religa sem cobrar o mês, e no mês seguinte cobra', async () => {
    const c = cenario();
    expect(await mudarComplemento(c.deps, CONTA, true)).toEqual({ cobrado: true, ate: null });
    expect(await mudarComplemento(c.deps, CONTA, true)).toEqual({ cobrado: true, ate: null });
    expect(await mudarComplemento(c.deps, CONTA, false)).toEqual({ cobrado: false, ate: new Date(FIM * 1000).toISOString() });
    expect(await mudarComplemento(c.deps, CONTA, true)).toEqual({ cobrado: true, ate: null });
    await mudarComplemento(c.deps, CONTA, false);
    c.dia('2026-12-25T12:00:00Z');
    await mudarComplemento(c.deps, CONTA, true);
    expect(c.stripe.ops).toEqual(['create create_prorations', 'delete none', 'create none', 'delete none', 'create create_prorations']);
    expect(c.banco).toEqual({ cobrado: true, ate: null });
    // O plano da Conta nunca é tocado.
    expect(c.stripe.assinatura.items.data.map((i) => i.id)).toContain('si_plano');
  });

  it.each([
    ['sem preço salvo', { precoId: null }, MSG_SEM_PRECO],
    ['preço que sumiu do Stripe', { precoId: 'price_FAKEsumiu' }, MSG_SEM_PRECO],
    ['teste grátis', { conta: { subscription_status: 'trialing' } }, MSG_TESTE_GRATIS],
    ['teste grátis só no Stripe', { sub: { status: 'trialing' } }, MSG_TESTE_GRATIS],
    ['pagamento pendente', { conta: { subscription_status: 'past_due' } }, MSG_PAGAMENTO_PENDENTE],
    ['sem assinatura', { conta: { subscription_id: null, subscription_status: null } }, MSG_SEM_ASSINATURA],
    ['cancelada', { sub: { status: 'canceled' } }, MSG_SEM_ASSINATURA],
    ['cancelamento marcado', { sub: { cancel_at_period_end: true } }, MSG_CANCELANDO],
    ['assinatura que não existe no Stripe', { conta: { subscription_id: 'sub_FAKEvelha' } }, 'não foi encontrada no Stripe'],
    ['assinatura de outra Conta', { sub: { metadata: { tenant_id: OUTRA } } }, 'é de outra Conta'],
    ['uma Loja', { conta: { kind: 'store' } }, 'Conta não encontrada'],
  ])('não liga: %s', async (_n, extra, frase) => {
    const c = cenario(extra as Parameters<typeof cenario>[0]);
    await expect(mudarComplemento(c.deps, CONTA, true)).rejects.toThrow(frase);
    expect(c.stripe.ops).toEqual([]);
    expect(c.banco.cobrado).toBe(false);
  });

  it('desligar continua possível com o preço tirado e com o cancelamento marcado', async () => {
    const c = cenario({ precoId: null, sub: { cancel_at_period_end: true, items: { data: [{ id: 'si_ia', quantity: 1, price: { id: PRECO, product: PRODUTO } }] } } });
    expect((await mudarComplemento(c.deps, CONTA, false)).cobrado).toBe(false);
    expect(c.stripe.ops).toEqual(['delete none']);
  });

  it('pedido sem sim ou não é recusado', async () => {
    await expect(mudarComplemento(cenario().deps, CONTA, 'sim')).rejects.toThrow('ligar');
  });
});

function usos(linhas: Array<Partial<UsoPendente>>, sub: Coisa = {}, produtoUsoId: string | null = PRODUTO_USO) {
  const stripe = stripeFalso(sub);
  const banco = new Map<string, UsoPendente & UsoPatch>(
    linhas.map((l, i) => {
      const id = l.id ?? USO.replace(/1$/, String(i + 1));
      return [id, { id, conta_id: CONTA, conta: 'Conta Exemplo', loja: 'Loja Centro', mes: '2026-11-01', valor_centavos: 151, tentativas: 0, dono: 'conta', dono_id: CONTA, assinatura: SUB, ...l }];
    }),
  );
  const rodar = () =>
    lancarUsos({
      stripe,
      produtoUsoId,
      pendentes: async () => [...banco.values()].filter((u) => !u.estado),
      atualizar: async (id, p) => { banco.set(id, { ...(banco.get(id) as UsoPendente), ...p }); },
    });
  return { stripe, banco, rodar };
}

describe('o gasto repassado na próxima fatura', () => {
  it('uma linha por Loja, com o valor, o mês e a marca; rodar de novo não duplica', async () => {
    const u = usos([{}, { loja: 'Loja Praia', valor_centavos: 777 }]);
    expect(await u.rodar()).toEqual({ lancados: 2, nao_cobrados: 0, esperando: 0, erros: 0 });
    expect(await u.rodar()).toEqual({ lancados: 0, nao_cobrados: 0, esperando: 0, erros: 0 });
    expect(u.stripe.avulsos).toHaveLength(2);
    expect(u.stripe.avulsos[0]).toMatchObject({
      customer: CLIENTE,
      subscription: SUB,
      price_data: { currency: 'brl', product: PRODUTO_USO, unit_amount: 151 },
      discountable: false,
      description: 'Uso do Agente de IA. Loja Centro, novembro de 2026',
      metadata: { convoflow_kind: 'agentes_ia_uso', uso_id: USO, conta_id: CONTA },
      chave: `agentes-ia-uso:${USO}`,
    });
  });

  it('o banco caiu depois de o Stripe criar: na volta acha a linha em vez de criar outra', async () => {
    const u = usos([{}]);
    u.stripe.avulsos.push({ id: 'ii_FAKEjaexiste', customer: CLIENTE, metadata: { uso_id: USO } });
    await u.rodar();
    expect(u.stripe.avulsos).toHaveLength(1);
    expect(u.banco.get(USO)).toMatchObject({ estado: 'lancada', stripe_invoice_item_id: 'ii_FAKEjaexiste' });
  });

  it.each([
    ['a Conta não tem assinatura', { assinatura: null }, {}],
    ['a Conta foi apagada', { dono_id: null }, {}],
    ['a assinatura não existe no Stripe', { assinatura: 'sub_FAKEvelha' }, {}],
    ['a assinatura foi cancelada no Stripe', {}, { status: 'canceled' }],
  ])('não cobra: %s', async (_n, linha, sub) => {
    const u = usos([linha as Partial<UsoPendente>], sub);
    expect((await u.rodar()).nao_cobrados).toBe(1);
    expect(u.banco.get(USO)).toMatchObject({ estado: 'nao_cobrada', motivo: 'sem_assinatura' });
    expect(u.stripe.avulsos).toEqual([]);
  });

  it('cancelamento marcado ou produto que falta: espera, sem perder a linha', async () => {
    for (const u of [usos([{}], { cancel_at_period_end: true }), usos([{}], {}, null)]) {
      expect((await u.rodar()).esperando).toBe(1);
      expect(u.banco.get(USO)?.estado).toBeUndefined();
      expect(u.banco.get(USO)?.tentativas).toBe(1);
    }
  });

  it('uma que falha não segura as outras', async () => {
    const u = usos([{}, { loja: 'Loja Praia' }]);
    const criar = u.stripe.invoiceItems.create;
    u.stripe.invoiceItems.create = vi.fn(async (p: Coisa, o: { idempotencyKey: string }) => {
      if (String(p.description).includes('Centro')) throw new Error('Stripe fora do ar');
      return criar(p, o);
    });
    expect(await u.rodar()).toMatchObject({ lancados: 1, erros: 1 });
    expect(u.banco.get(USO)).toMatchObject({ tentativas: 1, ultimo_erro: 'Stripe fora do ar' });
  });

  it('não lança na assinatura de outro dono; a da Revenda confere a Revenda', async () => {
    expect((await usos([{}], { metadata: { tenant_id: OUTRA } }).rodar()).erros).toBe(1);
    const r = usos([{ dono: 'revenda', dono_id: OUTRA }], { metadata: { revenda_id: OUTRA } });
    expect((await r.rodar()).lancados).toBe(1);
    expect(r.stripe.avulsos[0]?.description).toBe('Uso do Agente de IA. Conta Exemplo, Loja Centro, novembro de 2026');
  });

  it('o período da linha é o mês de Brasília', () => {
    expect(periodoDoUso('2026-12-01')).toEqual({ start: Date.parse('2026-12-01T03:00:00Z') / 1000, end: Date.parse('2027-01-01T03:00:00Z') / 1000 - 1 });
    expect(descricaoDoUso({ loja: 'X', mes: '2027-01-01', dono: 'conta', conta: null })).toBe('Uso do Agente de IA. X, janeiro de 2027');
  });
});

const linhaDeUso = (id: string, amount = 151) => ({ amount, quantity: 1, proration: false, price: { id: 'price_FAKEavulso', product: PRODUTO_USO }, metadata: { convoflow_kind: 'agentes_ia_uso', uso_id: id }, period: { start: 1, end: 2 } });
const linhaDoPlano = { amount: 19900, quantity: 1, proration: false, price: { id: 'price_FAKEplano', product: 'prod_FAKEplano' }, metadata: {}, period: { start: 100, end: 200 } };
const linhaDaIa = { amount: 9700, quantity: 1, proration: false, price: { id: PRECO, product: PRODUTO }, metadata: {}, period: { start: 100, end: 200 } };

describe('o webhook', () => {
  function webhook(produto: string | null = PRODUTO) {
    const gravado: string[] = [];
    const pagos = new Set<string>();
    return {
      gravado,
      pagos,
      deps: {
        produtoId: async () => produto,
        sincronizar: async (c: string, v: boolean) => { gravado.push(`${c} ${v}`); },
        linhasDaFatura: async () => [linhaDeUso(USO), linhaDeUso(OUTRA)],
        marcarPagos: async (ids: string[]) => {
          const novos = ids.filter((i) => !pagos.has(i));
          novos.forEach((i) => pagos.add(i));
          return novos.length;
        },
      },
    };
  }
  const sub = (status: string, comIa: boolean) => ({ status, items: { data: comIa ? [{ quantity: 1, price: { product: PRODUTO } }] : [] } });

  it('grava se a assinatura tem o item e ainda cobra', async () => {
    const w = webhook();
    for (const s of [sub('active', true), sub('past_due', true), sub('canceled', true), sub('active', false)]) {
      await agentesIaNoWebhook({ contaId: CONTA, assinatura: s }, w.deps);
    }
    expect(w.gravado.map((g) => g.split(' ')[1])).toEqual(['true', 'true', 'false', 'false']);
  });

  it('sem preço nunca salvo, ou assinatura que não foi gravada na Conta: não mexe', async () => {
    const w = webhook(null);
    await agentesIaNoWebhook({ contaId: CONTA, assinatura: sub('active', true) }, w.deps);
    await agentesIaNoWebhook({ assinatura: sub('active', true) }, webhook().deps);
    expect(w.gravado).toEqual([]);
  });

  it('fatura paga marca as linhas de uso; o evento repetido não marca de novo', async () => {
    const w = webhook();
    const fatura = { id: 'in_FAKE1', status: 'paid', lines: { data: [linhaDoPlano, linhaDeUso(USO)], has_more: false } };
    expect(await agentesIaNoWebhook({ fatura }, w.deps)).toEqual({ pagos: 1 });
    expect(await agentesIaNoWebhook({ fatura }, w.deps)).toEqual({ pagos: 0 });
    expect([...w.pagos]).toEqual([USO]);
  });

  it('fatura com mais linhas do que veio: busca todas', async () => {
    const w = webhook();
    await agentesIaNoWebhook({ fatura: { id: 'in_FAKE1', status: 'paid', lines: { data: [linhaDoPlano], has_more: true } } }, w.deps);
    expect([...w.pagos]).toEqual([USO, OUTRA]);
  });

  it('fatura não paga, ou sem linha de uso: nada', async () => {
    const w = webhook();
    await agentesIaNoWebhook({ fatura: { id: 'in_FAKE1', status: 'open', lines: { data: [linhaDeUso(USO)] } } }, w.deps);
    await agentesIaNoWebhook({ fatura: { id: 'in_FAKE1', status: 'paid', lines: { data: [linhaDoPlano] } } }, w.deps);
    expect(w.pagos.size).toBe(0);
  });

  it('o banco recusou: o erro sobe, para o Stripe reenviar', async () => {
    const w = webhook();
    w.deps.sincronizar = async () => { throw new Error('banco fora'); };
    await expect(agentesIaNoWebhook({ contaId: CONTA, assinatura: sub('active', true) }, w.deps)).rejects.toThrow('banco fora');
  });

  it('marca só o que é uso, sem repetir', () => {
    expect(usosDasLinhas([linhaDoPlano, linhaDeUso(USO), linhaDeUso(USO), { metadata: { convoflow_kind: 'agentes_ia_uso', uso_id: 'x' } }, null])).toEqual([USO]);
    expect(usosDasLinhas(undefined)).toEqual([]);
  });
});

describe('a nota fiscal da fatura', () => {
  const ids = { produtoAgentesIa: PRODUTO };
  const nota = (lines: unknown[]) => descricaoDoServico({ inicio: null, fim: null, itens: resumoDaFatura({ lines: { data: lines } }, ids) });
  const BASE = 'Licença de uso do software ConvoFlow, assinatura mensal do Plano Gerente com 5 Lojas incluídas.';

  it('o complemento e o uso, somado e em reais', () => {
    expect(nota([linhaDoPlano, linhaDaIa, linhaDeUso(USO, 100000), linhaDeUso(OUTRA, 23456)])).toBe(`${BASE} Agentes de IA. Uso do Agente de IA: R$ 1.234,56.`);
  });

  it('gasto absorvido: nenhuma linha de uso, nenhuma frase', () => {
    expect(nota([linhaDoPlano, linhaDaIa])).toBe(`${BASE} Agentes de IA.`);
    expect(nota([linhaDoPlano])).toBe(BASE);
  });

  it('ligado no meio do mês: a linha proporcional também diz o que é', () => {
    expect(nota([linhaDoPlano, linhaDaIa, { ...linhaDaIa, amount: 3100, proration: true }])).toBe(`${BASE} Agentes de IA. Inclui ajuste proporcional por mudança no plano.`);
    expect(nota([linhaDoPlano, { ...linhaDaIa, amount: 3100, proration: true }])).toContain('Agentes de IA.');
  });

  it('sem o produto dos Agentes de IA, o texto é o de sempre', () => {
    expect(resumoDaFatura({ lines: { data: [linhaDoPlano, linhaDaIa] } }, {})).toEqual({ lojas_extras: 0, atendentes_extras: 0, ajuste_proporcional: false });
  });

  it('a linha de uso, que é do mês passado, não estica o período da nota', () => {
    expect(invoicePeriod({ lines: { data: [linhaDoPlano, linhaDeUso(USO)] } })).toEqual({ start: new Date(100_000).toISOString(), end: new Date(200_000).toISOString() });
  });
});

describe('boleto vencido (sessão 2 do boleto)', () => {
  it('com boleto vencido e sem pagamento, nem liga nem desliga, e não toca no Stripe', async () => {
    const c = cenario();
    const deps = { ...c.deps, emAtraso: async () => true };
    await expect(mudarComplemento(deps, CONTA, true)).rejects.toThrow(MSG_EM_ATRASO);
    await expect(mudarComplemento(deps, CONTA, false)).rejects.toMatchObject({ status: 409 });
    expect(c.stripe.ops).toEqual([]);
  });
  it('sem boleto em atraso, liga como sempre', async () => {
    const c = cenario();
    expect(await mudarComplemento({ ...c.deps, emAtraso: async () => false }, CONTA, true)).toEqual({ cobrado: true, ate: null });
  });
});
