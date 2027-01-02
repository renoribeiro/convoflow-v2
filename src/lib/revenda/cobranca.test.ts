/**
 * A cobrança da Revenda (F4): a quantidade segue as Contas ativas, nada é
 * proporcional, fatura paga e falha de pagamento passam pela porta da F5,
 * uma Revenda nunca alcança a cobrança de outra e evento de Conta segue o
 * caminho de sempre.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  MARCA_CENTAVOS,
  MSG,
  RecusaDaCobranca,
  alvoDaAcao,
  conferirPrecoDeAtacado,
  criarAssinatura,
  decidirPagamento,
  definirAtacadoPadrao,
  descricaoDaNotaDaRevenda,
  diaDoAtraso,
  linhaDaFatura,
  parametrosDaAssinatura,
  parametrosDoPrecoPadrao,
  pedidoDaNotaDaRevenda,
  planejarItens,
  precoQueVale,
  revendaDoEvento,
  sincronizarUma,
  tratarEventoDaRevenda,
  usarAtacadoPadrao,
  validarAtacado,
  type DadosFiscaisDaRevenda,
  type DepsDaCobranca,
  type DepsDoWebhook,
  type SubscriptionLike,
} from '../../../supabase/functions/_shared/revenda-cobranca';

const ALFA = 'acacacac-0000-4000-8000-000000000001';
const BETA = 'acacacac-0000-4000-8000-000000000002';
const MARCA = 'price_MARCAFAKE';
const CONTA = 'prod_CONTAFAKE';
const ATACADO_ALFA = 'price_ATACADOALFAFAKE';
const ATACADO_NOVO = 'price_ATACADONOVOFAKE';

const preco = (id: string, product = CONTA, extra: Record<string, unknown> = {}) => ({ id, product, ...extra });
const assinatura = (itens: Array<{ id: string; price: ReturnType<typeof preco>; quantity: number }>, extra: Partial<SubscriptionLike> = {}): SubscriptionLike => ({
  id: 'sub_ALFAFAKE',
  status: 'active',
  metadata: { convoflow_kind: 'revenda', revenda_id: ALFA },
  items: { data: itens },
  current_period_end: 1767225600,
  ...extra,
});

const DADOS: DadosFiscaisDaRevenda = {
  person_type: 'cnpj',
  tax_id: '11222333000181',
  legal_name: 'Revenda Alfa Inventada Ltda',
  cep: '60000000',
  street: 'Rua Inventada',
  number: '10',
  complement: null,
  district: 'Centro',
  city: 'Fortaleza',
  city_ibge_code: '2304400',
  state: 'CE',
  invoice_email: 'financeiro@revenda-alfa.example',
};

describe('planejarItens: só marca e Conta de cliente, nada proporcional', () => {
  it('assinatura sem itens: cria a marca (1) e as Contas', () => {
    expect(planejarItens(assinatura([]), { precoMarca: MARCA, produtoConta: CONTA, precoAtacado: ATACADO_ALFA, contas: 3 })).toEqual([
      { op: 'criar', price: MARCA, quantity: 1 },
      { op: 'criar', price: ATACADO_ALFA, quantity: 3 },
    ]);
  });

  it('Conta nova: só a quantidade muda', () => {
    const sub = assinatura([
      { id: 'si_M', price: preco(MARCA, 'prod_MARCAFAKE'), quantity: 1 },
      { id: 'si_C', price: preco(ATACADO_ALFA), quantity: 2 },
    ]);
    expect(planejarItens(sub, { precoMarca: MARCA, produtoConta: CONTA, precoAtacado: ATACADO_ALFA, contas: 3 })).toEqual([
      { op: 'quantidade', itemId: 'si_C', quantity: 3 },
    ]);
  });

  it('nenhuma Conta ativa: o item fica com 0, a marca continua', () => {
    const sub = assinatura([
      { id: 'si_M', price: preco(MARCA, 'prod_MARCAFAKE'), quantity: 1 },
      { id: 'si_C', price: preco(ATACADO_ALFA), quantity: 2 },
    ]);
    expect(planejarItens(sub, { precoMarca: MARCA, produtoConta: CONTA, precoAtacado: ATACADO_ALFA, contas: 0 })).toEqual([
      { op: 'quantidade', itemId: 'si_C', quantity: 0 },
    ]);
  });

  it('preço novo: troca no item; item duplicado sai; item de outro produto nunca é tocado', () => {
    const sub = assinatura([
      { id: 'si_M', price: preco(MARCA, 'prod_MARCAFAKE'), quantity: 1 },
      { id: 'si_C', price: preco(ATACADO_ALFA), quantity: 2 },
      { id: 'si_D', price: preco('price_OUTROFAKE'), quantity: 1 },
      { id: 'si_X', price: preco('price_ESTRANHOFAKE', 'prod_ESTRANHOFAKE'), quantity: 5 },
    ]);
    const ops = planejarItens(sub, { precoMarca: MARCA, produtoConta: CONTA, precoAtacado: ATACADO_NOVO, contas: 2 });
    expect(ops).toEqual([
      { op: 'trocar_preco', itemId: 'si_C', price: ATACADO_NOVO, quantity: 2 },
      { op: 'remover', itemId: 'si_D' },
    ]);
    expect(JSON.stringify(ops)).not.toContain('si_X');
  });

  it('a assinatura nasce com os dois itens, primeira cobrança na hora, sem proporcional', () => {
    const p = parametrosDaAssinatura({ clienteId: 'cus_FAKE', revendaId: ALFA, revendaNome: 'Alfa', precoMarca: MARCA, precoAtacado: ATACADO_ALFA, contas: 2 });
    expect(p.items).toEqual([{ price: MARCA, quantity: 1 }, { price: ATACADO_ALFA, quantity: 2 }]);
    expect(p.proration_behavior).toBe('none');
    expect(p.payment_behavior).toBe('error_if_incomplete');
    expect(p.metadata).toEqual({ convoflow_kind: 'revenda', revenda_id: ALFA });
  });
});

describe('preço de atacado', () => {
  it('de R$ 1,00 a R$ 1.000,00, em centavos inteiros', () => {
    expect(validarAtacado(99).ok).toBe(false);
    expect(validarAtacado(100)).toEqual({ ok: true, valor: 100 });
    expect(validarAtacado('4990')).toEqual({ ok: true, valor: 4990 });
    expect(validarAtacado(100_001).ok).toBe(false);
    expect(validarAtacado(49.9).ok).toBe(false);
  });
  it('o preço tem de ser desta Revenda', () => {
    const p = { id: ATACADO_ALFA, product: CONTA, active: true, currency: 'brl', unit_amount: 4990, recurring: { interval: 'month' }, metadata: { revenda_id: ALFA } };
    expect(conferirPrecoDeAtacado(p, CONTA, ALFA)).toBeNull();
    expect(conferirPrecoDeAtacado(p, CONTA, BETA)).toMatch(/outra Revenda/);
    expect(conferirPrecoDeAtacado({ ...p, product: 'prod_OUTROFAKE' }, CONTA, ALFA)).toMatch(/Conta de cliente/);
  });
  it('o preço padrão serve para qualquer Revenda; padrão marcado com uma Revenda não passa', () => {
    const p = { id: 'price_PADRAOFAKE', product: CONTA, active: true, currency: 'brl', unit_amount: 4990, recurring: { interval: 'month' }, metadata: { revenda_atacado: 'padrao' } };
    expect(conferirPrecoDeAtacado(p, CONTA, ALFA)).toBeNull();
    expect(conferirPrecoDeAtacado(p, CONTA, BETA)).toBeNull();
    expect(conferirPrecoDeAtacado({ ...p, metadata: { revenda_atacado: 'padrao', revenda_id: BETA } }, CONTA, ALFA)).toMatch(/outra Revenda/);
    expect(parametrosDoPrecoPadrao({ produtoConta: CONTA, centavos: 4990 })).toMatchObject({
      product: CONTA, currency: 'brl', unit_amount: 4990, recurring: { interval: 'month' }, metadata: { revenda_atacado: 'padrao' },
    });
    expect(parametrosDoPrecoPadrao({ produtoConta: CONTA, centavos: 4990 }).metadata).not.toHaveProperty('revenda_id');
  });
  it('o preço que vale: o próprio; sem ele, o padrão; sem os dois, nenhum', () => {
    const padrao = { centavos: 4990, priceId: 'price_PADRAOFAKE' };
    expect(precoQueVale({ atacado_centavos: 3990, atacado_price_id: ATACADO_ALFA }, padrao)).toEqual({ centavos: 3990, priceId: ATACADO_ALFA, origem: 'proprio' });
    expect(precoQueVale({ atacado_centavos: null, atacado_price_id: null }, padrao)).toEqual({ centavos: 4990, priceId: 'price_PADRAOFAKE', origem: 'padrao' });
    expect(precoQueVale(null, padrao)?.origem).toBe('padrao');
    expect(precoQueVale(null, { centavos: null, priceId: null })).toBeNull();
    expect(precoQueVale({ atacado_centavos: null, atacado_price_id: null }, null)).toBeNull();
  });
});

/** Um Stripe falso que guarda cada chamada. */
function stripeFalso(sub: SubscriptionLike) {
  let atual = JSON.parse(JSON.stringify(sub)) as SubscriptionLike;
  const chamadas: Array<{ metodo: string; args: unknown[] }> = [];
  const anota = (metodo: string) => (...args: unknown[]) => {
    chamadas.push({ metodo, args });
  };
  return {
    chamadas,
    stripe: {
      subscriptions: { retrieve: vi.fn(async () => JSON.parse(JSON.stringify(atual))) },
      subscriptionItems: {
        create: vi.fn(async (a: { price: string; quantity: number }) => {
          anota('itens.criar')(a);
          atual.items!.data!.push({ id: `si_${chamadas.length}`, price: { id: a.price, product: a.price === MARCA ? 'prod_MARCAFAKE' : CONTA }, quantity: a.quantity });
        }),
        update: vi.fn(async (id: string, a: { quantity?: number; price?: string }) => {
          anota('itens.mudar')(id, a);
          const item = atual.items!.data!.find((i) => i.id === id)!;
          // Como o Stripe de verdade: trocar o preço sem mandar a quantidade volta o item para 1.
          if (a.price) item.price = { id: a.price, product: CONTA };
          if (a.quantity !== undefined) item.quantity = a.quantity;
          else if (a.price) item.quantity = 1;
        }),
        del: vi.fn(async (id: string, a: unknown) => {
          anota('itens.remover')(id, a);
          atual = { ...atual, items: { data: atual.items!.data!.filter((i) => i.id !== id) } };
        }),
      },
    },
  };
}

function dbFalso(resposta: boolean = true) {
  const rpc = vi.fn(async () => ({ data: resposta, error: null }));
  return { rpc, from: vi.fn() };
}

function depsDaCobranca(stripe: unknown, db: ReturnType<typeof dbFalso>): DepsDaCobranca {
  return {
    stripe, db: db as unknown as DepsDaCobranca['db'], precoMarca: MARCA, produtoConta: CONTA, portalConfig: null,
    siteUrl: 'https://revenda-alfa.example', usuarioId: null, agora: () => new Date('2026-12-01T12:00:00Z'),
  };
}

describe('sincronizar: a quantidade segue as Contas ativas, sem proporcional', () => {
  const base = assinatura([
    { id: 'si_M', price: preco(MARCA, 'prod_MARCAFAKE'), quantity: 1 },
    { id: 'si_C', price: preco(ATACADO_ALFA), quantity: 2 },
  ]);
  const linha = (contas: number) => ({ revenda_id: ALFA, stripe_subscription_id: 'sub_ALFAFAKE', atacado_price_id: ATACADO_ALFA, pedido_em: '2026-12-01T11:59:00Z', contas });

  it('Conta criada (2 para 3), suspensa (3 para 2) e reativada: cada mudança vira a quantidade, sempre com proration none', async () => {
    const f = stripeFalso(base);
    const db = dbFalso();
    for (const n of [3, 2, 3]) {
      const r = await sincronizarUma(depsDaCobranca(f.stripe, db), linha(n));
      expect(r).toMatchObject({ resultado: 'sincronizada', contas: n });
    }
    const mudancas = f.chamadas.filter((c) => c.metodo.startsWith('itens.'));
    expect(mudancas.map((c) => (c.args[1] as { quantity: number }).quantity)).toEqual([3, 2, 3]);
    for (const c of mudancas) expect((c.args[1] as { proration_behavior: string }).proration_behavior).toBe('none');
    // O banco recebe o que ficou no Stripe e o pedido lido (limpa só se ninguém pediu de novo).
    expect(db.rpc).toHaveBeenLastCalledWith('revenda_cobranca_sincronizada', expect.objectContaining({
      p_revenda: ALFA, p_quantidade: 3, p_pedido_em: '2026-12-01T11:59:00Z', p_erro: null,
    }));
  });

  it('preço novo com as mesmas 2 Contas: o Stripe continua cobrando 2 (a troca leva a quantidade)', async () => {
    const f = stripeFalso(base);
    const db = dbFalso();
    const r = await sincronizarUma(depsDaCobranca(f.stripe, db), { ...linha(2), atacado_price_id: ATACADO_NOVO });
    expect(r).toMatchObject({ resultado: 'sincronizada', contas: 2, operacoes: ['trocar_preco'] });
    const [troca] = f.chamadas.filter((c) => c.metodo === 'itens.mudar');
    expect(troca?.args[1]).toEqual({ price: ATACADO_NOVO, quantity: 2, proration_behavior: 'none' });
    expect(db.rpc).toHaveBeenLastCalledWith('revenda_cobranca_sincronizada', expect.objectContaining({ p_quantidade: 2, p_erro: null }));
  });

  it('preço novo e Conta nova juntos: uma troca só, já com a quantidade nova', async () => {
    const f = stripeFalso(base);
    const r = await sincronizarUma(depsDaCobranca(f.stripe, dbFalso()), { ...linha(3), atacado_price_id: ATACADO_NOVO });
    expect(r).toMatchObject({ resultado: 'sincronizada', contas: 3, operacoes: ['trocar_preco'] });
    expect(f.chamadas.filter((c) => c.metodo.startsWith('itens.'))).toHaveLength(1);
  });

  it('nada mudou: nenhuma chamada de escrita ao Stripe', async () => {
    const f = stripeFalso(base);
    const r = await sincronizarUma(depsDaCobranca(f.stripe, dbFalso()), linha(2));
    expect(r).toMatchObject({ resultado: 'sincronizada', operacoes: [] });
    expect(f.chamadas).toHaveLength(0);
  });

  it('assinatura de outra Revenda: não mexe e anota o erro', async () => {
    const f = stripeFalso({ ...base, metadata: { convoflow_kind: 'revenda', revenda_id: BETA } });
    const db = dbFalso();
    const r = await sincronizarUma(depsDaCobranca(f.stripe, db), linha(5));
    expect(r.resultado).toBe('erro');
    expect(f.chamadas).toHaveLength(0);
    expect(db.rpc).toHaveBeenCalledWith('revenda_cobranca_sincronizada', expect.objectContaining({ p_erro: expect.stringMatching(/outra Revenda/) }));
  });

  it('assinatura incompleta: espera (fica pendente), sem mexer', async () => {
    const f = stripeFalso({ ...base, status: 'incomplete' });
    const r = await sincronizarUma(depsDaCobranca(f.stripe, dbFalso()), linha(4));
    expect(r.resultado).toBe('aguardando');
    expect(f.chamadas).toHaveLength(0);
  });
});

describe('decidirPagamento: fatura paga marca em dia, falha marca em atraso', () => {
  const agora = new Date('2026-12-01T15:00:00Z');
  const fatura = (status: string, extra: Record<string, unknown> = {}) => ({ id: 'in_FAKE', status, status_transitions: { finalized_at: Date.parse('2026-11-30T10:00:00Z') / 1000 }, ...extra });

  it('paga com a assinatura ativa: em dia', () => {
    expect(decidirPagamento('invoice.paid', fatura('paid'), 'active', agora)).toEqual({ mudar: 'em_dia' });
    expect(decidirPagamento('invoice.payment_succeeded', fatura('paid'), 'active', agora)).toEqual({ mudar: 'em_dia' });
  });
  it('paga, mas outra fatura segue em atraso: não tira do atraso', () => {
    expect(decidirPagamento('invoice.paid', fatura('paid'), 'past_due', agora).mudar).toBeNull();
  });
  it('falha com a fatura aberta e a assinatura em atraso: em atraso desde o dia da cobrança (Fortaleza)', () => {
    expect(decidirPagamento('invoice.payment_failed', fatura('open'), 'past_due', agora)).toEqual({ mudar: 'em_atraso', desde: '2026-11-30' });
  });
  it('falha reentregue depois de paga: nada muda', () => {
    expect(decidirPagamento('invoice.payment_failed', fatura('paid'), 'active', agora).mudar).toBeNull();
  });
  it('falha da primeira fatura (assinatura incompleta): não marca atraso', () => {
    expect(decidirPagamento('invoice.payment_failed', fatura('open'), 'incomplete', agora).mudar).toBeNull();
  });
  it('outros eventos (assinatura atualizada, cliente) nunca mudam a situação', () => {
    expect(decidirPagamento('customer.subscription.updated', fatura('open'), 'past_due', agora).mudar).toBeNull();
    expect(decidirPagamento('customer.subscription.updated', null, 'active', agora).mudar).toBeNull();
  });
  it('data no futuro (relógio de teste do Stripe): fica hoje', () => {
    const futura = { status_transitions: { finalized_at: Date.parse('2027-01-05T10:00:00Z') / 1000 } };
    expect(diaDoAtraso(futura, agora)).toBe('2026-12-01');
  });
  it('a virada do dia é em Fortaleza (UTC menos 3)', () => {
    const f = { status_transitions: { finalized_at: Date.parse('2026-11-30T02:30:00Z') / 1000 } };
    expect(diaDoAtraso(f, agora)).toBe('2026-11-29');
  });
});

describe('revendaDoEvento: Revenda pelo cliente ou pela metadata; Conta segue o caminho de sempre', () => {
  const porCliente = vi.fn(async (c: string) => (c === 'cus_ALFAFAKE' ? ALFA : null));

  it('cliente de Revenda', async () => {
    expect(await revendaDoEvento({ type: 'invoice.paid', data: { object: { customer: 'cus_ALFAFAKE' } } }, porCliente)).toBe(ALFA);
  });
  it('evento de uma Conta (metadata tenant_id, cliente comum): null', async () => {
    const ev = { type: 'customer.subscription.updated', data: { object: { id: 'sub_CONTAFAKE', customer: 'cus_CONTAFAKE', metadata: { tenant_id: 'aaaaaaaa-0000-4000-8000-000000000201' } } } };
    expect(await revendaDoEvento(ev, porCliente)).toBeNull();
    const checkout = { type: 'checkout.session.completed', data: { object: { customer: 'cus_CONTAFAKE', client_reference_id: 'aaaaaaaa-0000-4000-8000-000000000201', metadata: {} } } };
    expect(await revendaDoEvento(checkout, porCliente)).toBeNull();
  });
  it('banco sem as tabelas da Revenda (consulta falha): só a metadata decide, sem lançar', async () => {
    const falha = vi.fn(async () => { throw new Error('relation does not exist'); });
    const log = vi.fn();
    expect(await revendaDoEvento({ type: 'invoice.paid', data: { object: { customer: 'cus_CONTAFAKE' } } }, falha, log)).toBeNull();
    expect(log).toHaveBeenCalled();
    const comMeta = { type: 'invoice.paid', data: { object: { customer: 'cus_X', subscription_details: { metadata: { convoflow_kind: 'revenda', revenda_id: BETA } } } } };
    expect(await revendaDoEvento(comMeta, falha)).toBe(BETA);
  });
  it('metadata que não é de Revenda nunca vira Revenda', async () => {
    const ev = { type: 'invoice.paid', data: { object: { customer: 'cus_Y', metadata: { revenda_id: BETA } } } };
    expect(await revendaDoEvento(ev, porCliente)).toBeNull();
  });
});

describe('tratarEventoDaRevenda: a fatura vira linha, a nota sai para a Revenda, a situação passa pela porta da F5', () => {
  const faturaPaga = {
    id: 'in_ALFAFAKE', status: 'paid', subscription: 'sub_ALFAFAKE', amount_due: 39880, amount_paid: 39880, currency: 'brl',
    billing_reason: 'subscription_cycle', number: 'FAKE-0002', created: Date.parse('2026-11-30T10:00:00Z') / 1000,
    status_transitions: { finalized_at: Date.parse('2026-11-30T11:00:00Z') / 1000, paid_at: Date.parse('2026-11-30T11:00:05Z') / 1000 },
    hosted_invoice_url: 'https://invoice.stripe.com/i/FAKE', invoice_pdf: 'https://pay.stripe.com/invoice/FAKE/pdf',
    lines: { data: [
      { quantity: 1, proration: false, price: { id: MARCA, product: 'prod_MARCAFAKE' }, period: { start: Date.parse('2026-11-30T10:00:00Z') / 1000, end: Date.parse('2026-12-30T10:00:00Z') / 1000 } },
      { quantity: 2, proration: false, price: { id: ATACADO_ALFA, product: CONTA }, period: { start: 0, end: 0 } },
    ] },
  };
  const subAtiva = assinatura([{ id: 'si_M', price: preco(MARCA, 'prod_MARCAFAKE'), quantity: 1 }, { id: 'si_C', price: preco(ATACADO_ALFA), quantity: 2 }]);

  function deps(over: Partial<DepsDoWebhook> = {}) {
    const gravadas: unknown[] = [];
    const pagamentos: unknown[] = [];
    const assinaturas: unknown[] = [];
    const d: DepsDoWebhook = {
      retrieveInvoice: vi.fn(async () => JSON.parse(JSON.stringify(faturaPaga))),
      retrieveSubscription: vi.fn(async () => JSON.parse(JSON.stringify(subAtiva))),
      assinaturaGravada: vi.fn(async () => ({ stripe_subscription_id: 'sub_ALFAFAKE' })),
      atualizarAssinatura: vi.fn(async (_id, atual, p) => { assinaturas.push({ ...p, _atual: atual }); }),
      gravarFatura: vi.fn(async (l) => { gravadas.push(l); }),
      dadosFiscais: vi.fn(async () => DADOS),
      definirPagamento: vi.fn(async (id, s, desde) => { pagamentos.push([id, s, desde]); }),
      produtoConta: CONTA,
      precoMarca: MARCA,
      notaLigada: false,
      agora: () => new Date('2026-12-01T12:00:00Z'),
      ...over,
    };
    return { d, gravadas, pagamentos, assinaturas };
  }

  it('invoice.paid: grava a fatura (2 Contas, sem proporcional), nota desligada com o pedido da Revenda, e marca em dia', async () => {
    const { d, gravadas, pagamentos, assinaturas } = deps();
    const r = await tratarEventoDaRevenda({ type: 'invoice.paid', data: { object: { id: 'in_ALFAFAKE', customer: 'cus_ALFAFAKE' } } }, ALFA, d);
    expect(r.pagamento).toEqual({ mudar: 'em_dia' });
    expect(pagamentos).toEqual([[ALFA, 'em_dia', null]]);
    const f = gravadas[0] as ReturnType<typeof linhaDaFatura>;
    expect(f).toMatchObject({ revenda_id: ALFA, situacao: 'paid', contas_cobradas: 2, proporcional: false, nota_status: 'desligada', pago_centavos: 39880 });
    expect(f!.nota_pedido!.tomador).toMatchObject({ tipo: 'cnpj', documento: DADOS.tax_id, nome: DADOS.legal_name, email: DADOS.invoice_email });
    expect(f!.nota_pedido!.valorCentavos).toBe(39880);
    // Só grava se a linha ainda tiver esta assinatura (compara e troca).
    expect(assinaturas[0]).toMatchObject({ assinatura_situacao: 'active', quantidade_cobrada: 2, _atual: 'sub_ALFAFAKE' });
  });

  it('invoice.payment_failed: fatura aberta e assinatura em atraso viram "em atraso" pela porta', async () => {
    const { d, pagamentos, gravadas } = deps({
      retrieveInvoice: vi.fn(async () => ({ ...faturaPaga, status: 'open', amount_paid: 0, attempt_count: 1 })),
      retrieveSubscription: vi.fn(async () => ({ ...subAtiva, status: 'past_due' })),
    });
    const r = await tratarEventoDaRevenda({ type: 'invoice.payment_failed', data: { object: { id: 'in_ALFAFAKE' } } }, ALFA, d);
    expect(r.pagamento).toEqual({ mudar: 'em_atraso', desde: '2026-11-30' });
    expect(pagamentos).toEqual([[ALFA, 'em_atraso', '2026-11-30']]);
    expect(gravadas[0]).toMatchObject({ situacao: 'open', tentativas: 1, nota_status: null, falhou_em: '2026-12-01T12:00:00.000Z' });
  });

  it('nota ligada: a fatura paga entra na fila', async () => {
    const { d, gravadas } = deps({ notaLigada: true });
    await tratarEventoDaRevenda({ type: 'invoice.paid', data: { object: { id: 'in_ALFAFAKE' } } }, ALFA, d);
    expect(gravadas[0]).toMatchObject({ nota_status: 'aguardando_emissao' });
  });

  it('assinatura de outra Revenda: nada gravado, nada muda', async () => {
    const { d, gravadas, pagamentos, assinaturas } = deps({
      retrieveSubscription: vi.fn(async () => ({ ...subAtiva, metadata: { convoflow_kind: 'revenda', revenda_id: BETA } })),
    });
    const r = await tratarEventoDaRevenda({ type: 'invoice.paid', data: { object: { id: 'in_ALFAFAKE' } } }, ALFA, d);
    expect(r.pagamento.mudar).toBeNull();
    expect(gravadas).toHaveLength(0);
    expect(pagamentos).toHaveLength(0);
    expect(assinaturas).toHaveLength(0);
  });

  it('assinatura atualizada (a quantidade mudou): só o quadro, nunca a situação', async () => {
    const { d, pagamentos, assinaturas } = deps();
    await tratarEventoDaRevenda({ type: 'customer.subscription.updated', data: { object: { id: 'sub_ALFAFAKE' } } }, ALFA, d);
    expect(pagamentos).toHaveLength(0);
    expect(assinaturas).toHaveLength(1);
  });

  it('linha sem assinatura: adota a assinatura viva (com o cliente), nunca a encerrada', async () => {
    const viva = deps({
      assinaturaGravada: vi.fn(async () => ({ stripe_subscription_id: null })),
      retrieveSubscription: vi.fn(async () => ({ ...subAtiva, customer: 'cus_ALFAFAKE' })),
    });
    await tratarEventoDaRevenda({ type: 'customer.subscription.created', data: { object: { id: 'sub_ALFAFAKE' } } }, ALFA, viva.d);
    // Adota só se a linha ainda estiver sem assinatura (compara e troca).
    expect(viva.assinaturas[0]).toMatchObject({ stripe_customer_id: 'cus_ALFAFAKE', stripe_subscription_id: 'sub_ALFAFAKE', _atual: null });

    const encerrada = deps({
      assinaturaGravada: vi.fn(async () => ({ stripe_subscription_id: null })),
      retrieveSubscription: vi.fn(async () => ({ ...subAtiva, status: 'canceled', customer: 'cus_ALFAFAKE' })),
    });
    await tratarEventoDaRevenda({ type: 'customer.subscription.deleted', data: { object: { id: 'sub_ALFAFAKE' } } }, ALFA, encerrada.d);
    expect(encerrada.assinaturas).toHaveLength(0);

    const outra = deps({ assinaturaGravada: vi.fn(async () => ({ stripe_subscription_id: 'sub_OUTRAFAKE' })) });
    await tratarEventoDaRevenda({ type: 'customer.subscription.updated', data: { object: { id: 'sub_ALFAFAKE' } } }, ALFA, outra.d);
    expect(outra.assinaturas).toHaveLength(0);
  });

  it('erro do banco na porta: lança (o webhook responde 500 e o Stripe reenvia)', async () => {
    const { d } = deps({ definirPagamento: vi.fn(async () => { throw new Error('porta fora'); }) });
    await expect(tratarEventoDaRevenda({ type: 'invoice.paid', data: { object: { id: 'in_ALFAFAKE' } } }, ALFA, d)).rejects.toThrow('porta fora');
  });
});

describe('nota fiscal da Revenda', () => {
  it('tomador com os dados fiscais da Revenda e texto sem hífen nem travessão', () => {
    const p = pedidoDaNotaDaRevenda(
      { paga_em: '2026-11-30T11:00:05Z', pago_centavos: 39880, periodo_inicio: '2026-11-30T10:00:00Z', periodo_fim: '2026-12-30T10:00:00Z', contas_cobradas: 2 },
      DADOS,
    );
    expect(p.competencia).toBe('2026-11-30');
    expect(p.tomador.endereco).toEqual({ cMun: '2304400', cep: '60000000', logradouro: 'Rua Inventada', numero: '10', complemento: '', bairro: 'Centro' });
    expect(p.descricao).toBe(
      'Licença de uso do software ConvoFlow para revenda com marca própria, assinatura mensal. Período de 30/11/2026 a 30/12/2026. Contas de cliente cobradas: 2.',
    );
    expect(descricaoDaNotaDaRevenda({ inicio: null, fim: null, contas: 0 })).not.toMatch(/[-–—]/);
  });

  it('fatura de R$ 0 não gera nota', () => {
    const l = linhaDaFatura({ id: 'in_ZERO', status: 'paid', amount_due: 0, amount_paid: 0, status_transitions: { paid_at: 1 } }, {
      revendaId: ALFA, produtoConta: CONTA, precoMarca: MARCA, falhouAgora: false, agora: new Date(), notaLigada: true, dados: DADOS,
    });
    expect(l).toMatchObject({ nota_status: 'sem_nota', nota_pedido: null });
  });
});

describe('alvoDaAcao: uma Revenda nunca alcança a cobrança de outra', () => {
  const revendaAlfa = { superadmin: false, revendaId: ALFA };
  const superadmin = { superadmin: true, revendaId: null };

  it('a Revenda vê o próprio resumo, abre o próprio portal e paga a própria fatura', () => {
    expect(alvoDaAcao('resumo', revendaAlfa, null)).toEqual({ acao: 'resumo', revendaId: ALFA });
    expect(alvoDaAcao('portal', revendaAlfa, ALFA)).toEqual({ acao: 'portal', revendaId: ALFA });
    expect(alvoDaAcao('pagar_pendente', revendaAlfa, undefined)).toEqual({ acao: 'pagar_pendente', revendaId: ALFA });
  });
  it('a Revenda pedindo a outra: recusa (403), em toda ação', () => {
    for (const acao of ['resumo', 'portal', 'pagar_pendente']) {
      expect(() => alvoDaAcao(acao, revendaAlfa, BETA)).toThrow(RecusaDaCobranca);
      try { alvoDaAcao(acao, revendaAlfa, BETA); } catch (e) { expect((e as RecusaDaCobranca).status).toBe(403); }
    }
  });
  it('a Revenda não define preço, não cria assinatura e não sincroniza', () => {
    for (const acao of ['definir_atacado', 'criar_assinatura', 'sincronizar']) {
      expect(() => alvoDaAcao(acao, revendaAlfa, ALFA)).toThrow(/Superadmin/);
    }
  });
  it('o preço padrão é só do Superadmin e não pede Revenda; voltar ao padrão pede', () => {
    expect(alvoDaAcao('padrao', superadmin, undefined)).toEqual({ acao: 'padrao', revendaId: null });
    expect(alvoDaAcao('definir_atacado_padrao', superadmin, ALFA)).toEqual({ acao: 'definir_atacado_padrao', revendaId: null });
    expect(alvoDaAcao('usar_atacado_padrao', superadmin, BETA)).toEqual({ acao: 'usar_atacado_padrao', revendaId: BETA });
    expect(() => alvoDaAcao('usar_atacado_padrao', superadmin, null)).toThrow(/Diga qual/);
    for (const acao of ['padrao', 'definir_atacado_padrao', 'usar_atacado_padrao']) {
      expect(() => alvoDaAcao(acao, revendaAlfa, ALFA)).toThrow(/Superadmin/);
      expect(() => alvoDaAcao(acao, { superadmin: false, revendaId: null }, null)).toThrow(RecusaDaCobranca);
    }
  });
  it('o Superadmin escolhe a Revenda e não abre o portal dela', () => {
    expect(alvoDaAcao('definir_atacado', superadmin, BETA)).toEqual({ acao: 'definir_atacado', revendaId: BETA });
    expect(() => alvoDaAcao('resumo', superadmin, null)).toThrow(/Diga qual/);
    expect(() => alvoDaAcao('portal', superadmin, ALFA)).toThrow(RecusaDaCobranca);
  });
  it('login sem Revenda (Gerente, login suspenso): recusa tudo', () => {
    for (const acao of ['resumo', 'portal', 'definir_atacado']) {
      expect(() => alvoDaAcao(acao, { superadmin: false, revendaId: null }, ALFA)).toThrow(RecusaDaCobranca);
    }
  });
  it('ação desconhecida e Revenda inválida', () => {
    expect(() => alvoDaAcao('apagar_tudo', superadmin, ALFA)).toThrow(/desconhecida/);
    expect(() => alvoDaAcao('resumo', superadmin, 'nao-e-uuid')).toThrow(/inválida/);
  });
});

describe('criarAssinatura: sem cartão, sem preço ou já com assinatura, nada é criado', () => {
  function db(linha: Record<string, unknown> | null, dados: unknown = DADOS, padrao: Record<string, unknown> | null = null) {
    const tabela = (t: string) => {
      const q: Record<string, unknown> = {};
      const resultado = () => {
        if (t === 'revendas') return { data: { id: ALFA, nome: 'Revenda Alfa' }, error: null };
        if (t === 'revenda_assinaturas') return { data: linha, error: null };
        if (t === 'revenda_dados_fiscais') return { data: dados, error: null };
        if (t === 'revenda_atacado_padrao') return { data: padrao, error: null };
        return { data: null, error: null };
      };
      let modo = 'ler';
      q.select = () => q; q.eq = () => q; q.maybeSingle = async () => resultado();
      q.update = vi.fn(() => { modo = 'mudar'; return q; });
      q.insert = vi.fn(async () => ({ error: null }));
      q.then = (ok: (v: unknown) => unknown) => ok(modo === 'mudar' ? { data: [{ revenda_id: ALFA }], error: null } : resultado());
      return q;
    };
    return { from: vi.fn(tabela), rpc: vi.fn(async (fn: string) => ({ data: fn === 'revenda_com_termos' ? true : 2, error: null })) };
  }
  const stripeBase = (extra: Record<string, unknown> = {}) => ({
    prices: { retrieve: vi.fn(async (): Promise<Record<string, unknown>> => ({ id: ATACADO_ALFA, product: CONTA, active: true, currency: 'brl', unit_amount: 4990, recurring: { interval: 'month' }, metadata: { revenda_id: ALFA } })) },
    customers: {
      retrieve: vi.fn(async (): Promise<unknown> => ({ id: 'cus_ALFAFAKE', invoice_settings: { default_payment_method: null } })),
      update: vi.fn(async () => ({})),
      create: vi.fn(async () => ({ id: 'cus_ALFAFAKE' })),
    },
    subscriptions: { list: vi.fn(async () => ({ data: [] })), create: vi.fn(), retrieve: vi.fn() },
    ...extra,
  });
  const deps = (stripe: unknown, d: ReturnType<typeof db>): DepsDaCobranca => ({
    stripe, db: d as unknown as DepsDaCobranca['db'], precoMarca: MARCA, produtoConta: CONTA, portalConfig: null,
    siteUrl: 'https://x.example', usuarioId: null, agora: () => new Date('2026-12-01T12:00:00Z'),
  });

  it('sem preço próprio e sem padrão: recusa antes do Stripe, dizendo dos dois', async () => {
    const s = stripeBase();
    await expect(criarAssinatura(deps(s, db({ revenda_id: ALFA, atacado_price_id: null })), ALFA)).rejects.toThrow(MSG.semPreco);
    await expect(
      criarAssinatura(deps(s, db({ revenda_id: ALFA, atacado_price_id: null }, DADOS, { atacado_centavos: null, atacado_price_id: null })), ALFA),
    ).rejects.toThrow(/preço padrão/);
    expect(s.prices.retrieve).not.toHaveBeenCalled();
    expect(s.subscriptions.create).not.toHaveBeenCalled();
  });
  it('sem preço próprio, com padrão: cria com o preço padrão', async () => {
    const s = stripeBase();
    s.prices.retrieve = vi.fn(async (): Promise<Record<string, unknown>> => ({ id: 'price_PADRAOFAKE', product: CONTA, active: true, currency: 'brl', unit_amount: 4990, recurring: { interval: 'month' }, metadata: { revenda_atacado: 'padrao' } }));
    s.customers.retrieve = vi.fn(async () => ({ id: 'cus_ALFAFAKE', invoice_settings: { default_payment_method: { id: 'pm_FAKE', card: { brand: 'visa', last4: '4242' } } } }));
    s.subscriptions.create = vi.fn(async (p: { items: unknown }) => ({ ...p, id: 'sub_NOVAFAKE', status: 'active', items: { data: [] } }));
    const linha = { revenda_id: ALFA, atacado_price_id: null, atacado_centavos: null, stripe_customer_id: 'cus_ALFAFAKE' };
    await criarAssinatura(deps(s, db(linha, DADOS, { atacado_centavos: 4990, atacado_price_id: 'price_PADRAOFAKE' })), ALFA);
    expect(s.prices.retrieve).toHaveBeenCalledWith('price_PADRAOFAKE');
    const [params] = s.subscriptions.create.mock.calls[0] as [Record<string, unknown>];
    expect(params).toMatchObject({ items: [{ price: MARCA, quantity: 1 }, { price: 'price_PADRAOFAKE', quantity: 2 }] });
  });
  it('com preço próprio e padrão: vale o próprio', async () => {
    const s = stripeBase();
    s.customers.retrieve = vi.fn(async () => ({ id: 'cus_ALFAFAKE', invoice_settings: { default_payment_method: { id: 'pm_FAKE', card: { brand: 'visa', last4: '4242' } } } }));
    s.subscriptions.create = vi.fn(async (p: { items: unknown }) => ({ ...p, id: 'sub_NOVAFAKE', status: 'active', items: { data: [] } }));
    const linha = { revenda_id: ALFA, atacado_price_id: ATACADO_ALFA, atacado_centavos: 3990, stripe_customer_id: 'cus_ALFAFAKE' };
    await criarAssinatura(deps(s, db(linha, DADOS, { atacado_centavos: 4990, atacado_price_id: 'price_PADRAOFAKE' })), ALFA);
    const [params] = s.subscriptions.create.mock.calls[0] as [Record<string, unknown>];
    expect(params).toMatchObject({ items: [{ price: MARCA, quantity: 1 }, { price: ATACADO_ALFA, quantity: 2 }] });
  });
  it('sem dados fiscais: recusa', async () => {
    const s = stripeBase();
    await expect(criarAssinatura(deps(s, db({ revenda_id: ALFA, atacado_price_id: ATACADO_ALFA, atacado_centavos: 4990 }, null)), ALFA)).rejects.toThrow(/dados fiscais/);
  });
  it('sem cartão: recusa e não cria assinatura', async () => {
    const s = stripeBase();
    await expect(
      criarAssinatura(deps(s, db({ revenda_id: ALFA, atacado_price_id: ATACADO_ALFA, atacado_centavos: 4990, stripe_customer_id: 'cus_ALFAFAKE' })), ALFA),
    ).rejects.toThrow(/cadastrou o cartão/);
    expect(s.subscriptions.create).not.toHaveBeenCalled();
  });
  it('com cartão: cria com 2 Contas ativas e sem proporcional', async () => {
    const s = stripeBase();
    s.customers.retrieve = vi.fn(async () => ({ id: 'cus_ALFAFAKE', invoice_settings: { default_payment_method: { id: 'pm_FAKE', card: { brand: 'visa', last4: '4242' } } } }));
    s.subscriptions.create = vi.fn(async (p: { items: unknown }) => ({ ...p, id: 'sub_NOVAFAKE', status: 'active', items: { data: [] } }));
    const r = await criarAssinatura(deps(s, db({ revenda_id: ALFA, atacado_price_id: ATACADO_ALFA, atacado_centavos: 4990, stripe_customer_id: 'cus_ALFAFAKE' })), ALFA);
    expect(r).toMatchObject({ assinatura: 'sub_NOVAFAKE', contas: 2, adotada: false });
    const [params] = s.subscriptions.create.mock.calls[0] as [Record<string, unknown>];
    expect(params).toMatchObject({ proration_behavior: 'none', items: [{ price: MARCA, quantity: 1 }, { price: ATACADO_ALFA, quantity: 2 }] });
  });
  it('a marca custa R$ 299', () => {
    expect(MARCA_CENTAVOS).toBe(29_900);
  });
});

describe('preço padrão: trocar o padrão troca quem segue; preço próprio não muda', () => {
  type Op = { t: string; ops: Array<[string, unknown[]]> };
  /** Banco falso: cada consulta é anotada; a resposta vem de `responder`. */
  function bancoFalso(responder: (q: Op) => unknown, rpcs: Record<string, unknown> = {}) {
    const consultas: Op[] = [];
    const from = vi.fn((t: string) => {
      const q: Op = { t, ops: [] };
      consultas.push(q);
      const cadeia: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'not', 'order', 'limit', 'update', 'insert', 'in', 'neq']) {
        cadeia[m] = (...args: unknown[]) => { q.ops.push([m, args]); return cadeia; };
      }
      cadeia.maybeSingle = async () => responder(q);
      cadeia.then = (ok: (v: unknown) => unknown, erro?: (e: unknown) => unknown) => Promise.resolve(responder(q)).then(ok, erro);
      return cadeia;
    });
    const rpc = vi.fn(async (fn: string) => ({ data: fn in rpcs ? rpcs[fn] : null, error: null }));
    return { from, rpc, consultas };
  }
  const tem = (q: Op, m: string) => q.ops.some(([n]) => n === m);
  const depsCom = (stripe: unknown, db: ReturnType<typeof bancoFalso>): DepsDaCobranca => ({
    stripe, db: db as unknown as DepsDaCobranca['db'], precoMarca: MARCA, produtoConta: CONTA, portalConfig: null,
    siteUrl: 'https://x.example', usuarioId: 'aaaaaaaa-0000-4000-8000-000000000001', agora: () => new Date('2026-12-18T12:00:00Z'),
  });

  it('padrão novo: cria o preço sem Revenda, grava, registra e troca o item de quem segue, sem proporcional; arquiva o antigo', async () => {
    const sub = assinatura([
      { id: 'si_M', price: preco(MARCA, 'prod_MARCAFAKE'), quantity: 1 },
      { id: 'si_C', price: preco('price_PADRAOVELHOFAKE'), quantity: 2 },
    ], { id: 'sub_BETAFAKE', metadata: { convoflow_kind: 'revenda', revenda_id: BETA } });
    const { stripe, chamadas } = stripeFalso(sub);
    const s = {
      ...stripe,
      prices: { create: vi.fn(async () => ({ id: 'price_PADRAONOVOFAKE' })), update: vi.fn(async () => ({})) },
    };
    const db = bancoFalso((q) => {
      if (q.t === 'revenda_atacado_padrao' && tem(q, 'update')) return { data: [{ id: true }], error: null };
      if (q.t === 'revenda_atacado_padrao') return { data: { atacado_centavos: 3990, atacado_price_id: 'price_PADRAOVELHOFAKE', mudado_em: null }, error: null };
      if (q.t === 'revenda_assinaturas') return { data: [{ revenda_id: BETA, assinatura_situacao: 'active' }], error: null };
      return { data: null, error: null };
    }, {
      revenda_cobranca_a_sincronizar: [{ revenda_id: BETA, stripe_subscription_id: 'sub_BETAFAKE', atacado_price_id: 'price_PADRAONOVOFAKE', pedido_em: '2026-12-18T12:00:00Z', contas: 2 }],
      revenda_cobranca_sincronizada: true,
    });
    const r = await definirAtacadoPadrao(depsCom(s, db), 4990, 'decisão dos donos');
    expect(r).toEqual({ mudou: true, centavos: 4990, seguem: 1, sincronizadas: 1, pendentes: 0 });
    const [criado] = s.prices.create.mock.calls[0] as unknown as [Record<string, unknown>];
    expect(criado).toMatchObject({ unit_amount: 4990, metadata: { revenda_atacado: 'padrao' } });
    expect((criado.metadata as Record<string, unknown>).revenda_id).toBeUndefined();
    const registro = db.consultas.find((q) => q.t === 'revenda_atacado_registro' && tem(q, 'insert'));
    expect(registro?.ops.find(([m]) => m === 'insert')?.[1][0]).toMatchObject({ revenda_id: null, padrao: true, preco_antes: 3990, preco_depois: 4990 });
    expect(chamadas).toEqual([
      { metodo: 'itens.mudar', args: ['si_C', { price: 'price_PADRAONOVOFAKE', quantity: 2, proration_behavior: 'none' }] },
    ]);
    expect(s.prices.update).toHaveBeenCalledWith('price_PADRAOVELHOFAKE', { active: false });
  });

  it('alguma Revenda não trocou: o padrão antigo fica ativo (o cron refaz)', async () => {
    const s = {
      subscriptions: { retrieve: vi.fn(async () => { throw new Error('Stripe fora'); }) },
      subscriptionItems: { create: vi.fn(), update: vi.fn(), del: vi.fn() },
      prices: { create: vi.fn(async () => ({ id: 'price_PADRAONOVOFAKE' })), update: vi.fn(async () => ({})) },
    };
    const db = bancoFalso((q) => {
      if (q.t === 'revenda_atacado_padrao' && tem(q, 'update')) return { data: [{ id: true }], error: null };
      if (q.t === 'revenda_atacado_padrao') return { data: { atacado_centavos: 3990, atacado_price_id: 'price_PADRAOVELHOFAKE' }, error: null };
      if (q.t === 'revenda_assinaturas') return { data: [{ revenda_id: BETA, assinatura_situacao: 'active' }], error: null };
      return { data: null, error: null };
    }, {
      revenda_cobranca_a_sincronizar: [{ revenda_id: BETA, stripe_subscription_id: 'sub_BETAFAKE', atacado_price_id: 'price_PADRAONOVOFAKE', pedido_em: null, contas: 2 }],
      revenda_cobranca_sincronizada: false,
    });
    const r = await definirAtacadoPadrao(depsCom(s, db), 4990, null);
    expect(r).toMatchObject({ mudou: true, seguem: 1, sincronizadas: 0, pendentes: 1 });
    expect(s.prices.update).not.toHaveBeenCalled();
  });

  it('mesmo valor: nada muda; fora da faixa: recusa antes do Stripe', async () => {
    const s = { prices: { create: vi.fn() } };
    const db = bancoFalso((q) => (q.t === 'revenda_atacado_padrao' ? { data: { atacado_centavos: 4990, atacado_price_id: 'price_PADRAOFAKE' }, error: null } : { data: null, error: null }));
    expect(await definirAtacadoPadrao(depsCom(s, db), 4990, null)).toMatchObject({ mudou: false });
    await expect(definirAtacadoPadrao(depsCom(s, db), 50, null)).rejects.toThrow(/R\$ 1,00/);
    expect(s.prices.create).not.toHaveBeenCalled();
  });

  it('voltar ao padrão: limpa o preço próprio, registra "depois vazio", troca o item para o padrão e arquiva o próprio', async () => {
    const sub = assinatura([
      { id: 'si_M', price: preco(MARCA, 'prod_MARCAFAKE'), quantity: 1 },
      { id: 'si_C', price: preco(ATACADO_ALFA), quantity: 2 },
    ]);
    const { stripe, chamadas } = stripeFalso(sub);
    const s = { ...stripe, prices: { update: vi.fn(async () => ({})) } };
    const db = bancoFalso((q) => {
      if (q.t === 'revendas') return { data: { id: ALFA, nome: 'Revenda Alfa' }, error: null };
      if (q.t === 'revenda_atacado_padrao') return { data: { atacado_centavos: 4990, atacado_price_id: 'price_PADRAOFAKE' }, error: null };
      if (q.t === 'revenda_assinaturas' && tem(q, 'update')) return { data: [{ revenda_id: ALFA }], error: null };
      if (q.t === 'revenda_assinaturas') {
        return { data: { revenda_id: ALFA, atacado_centavos: 3990, atacado_price_id: ATACADO_ALFA, stripe_subscription_id: 'sub_ALFAFAKE', sincronizar_pedido_em: null }, error: null };
      }
      return { data: null, error: null };
    }, { revenda_contas_cobradas: 2, revenda_cobranca_sincronizada: true });
    const r = await usarAtacadoPadrao(depsCom(s, db), ALFA, null);
    expect(r).toMatchObject({ mudou: true, centavos: 4990, sincronia: { resultado: 'sincronizada' } });
    const gravou = db.consultas.find((q) => q.t === 'revenda_assinaturas' && tem(q, 'update'));
    expect(gravou?.ops.find(([m]) => m === 'update')?.[1][0]).toMatchObject({ atacado_centavos: null, atacado_price_id: null });
    const registro = db.consultas.find((q) => q.t === 'revenda_atacado_registro' && tem(q, 'insert'));
    expect(registro?.ops.find(([m]) => m === 'insert')?.[1][0]).toMatchObject({ revenda_id: ALFA, preco_antes: 3990, preco_depois: null, price_id_depois: null });
    expect(chamadas).toEqual([{ metodo: 'itens.mudar', args: ['si_C', { price: 'price_PADRAOFAKE', quantity: 2, proration_behavior: 'none' }] }]);
    expect(s.prices.update).toHaveBeenCalledWith(ATACADO_ALFA, { active: false });
  });

  it('voltar ao padrão sem padrão: recusa e nada muda', async () => {
    const db = bancoFalso((q) => {
      if (q.t === 'revendas') return { data: { id: ALFA, nome: 'Revenda Alfa' }, error: null };
      if (q.t === 'revenda_atacado_padrao') return { data: { atacado_centavos: null, atacado_price_id: null }, error: null };
      return { data: null, error: null };
    });
    await expect(usarAtacadoPadrao(depsCom({}, db), ALFA, null)).rejects.toThrow(MSG.semPadrao);
    expect(db.consultas.some((q) => tem(q, 'update') || tem(q, 'insert'))).toBe(false);
  });
});
