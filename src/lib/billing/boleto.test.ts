/**
 * Boleto, sessão 2: a cobrança por boleto no servidor (_shared/boleto.ts).
 *
 * O "mundo" é um Stripe em memória com as regras medidas no ensaio
 * (docs/BOLETO_ENSAIO.md): confirmar o pagamento de uma fatura gera o boleto;
 * com o boleto valendo o Stripe recusa outro (payment_intent_unexpected_state);
 * vencido, aceita outro na mesma fatura. O banco é um mapa com a regra de
 * public.boleto_gravar (a situação só anda para a frente; boleto novo soma uma
 * geração). Ids do Stripe com FAKE; UUIDs óbvios.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  BoletoError,
  DIAS_PARA_PAGAR,
  MSG_PRIMEIRO_VENCIDO,
  MSG_PRIMEIRO_VENCIDO_AGUARDE,
  MSG_SEM_BOLETO,
  VALIDADE_DO_BOLETO_DIAS,
  assinarPorBoleto,
  boletoNoWebhook,
  boletoParaTela,
  contaComBoletoEmAtraso,
  dadosDoPagador,
  datasDoVencimento,
  diaDeBrasilia,
  diasAteOVencimento,
  gerarNovoBoleto,
  linhaDaFatura,
  ponteiroDoBoleto,
  precisaGerarBoleto,
  type BoletoGravado,
  type LinhaDoBoleto,
} from '../../../supabase/functions/_shared/boleto';
import type { LinhaDaRecusa } from '../../../supabase/functions/_shared/boleto-recusa';
import { recordChargeFromEvent, type ChargeDeps, type ChargeRow } from '../../../supabase/functions/_shared/billing-charges';
import type { BillingDetailsRow } from '../../../supabase/functions/_shared/billing-details';

const CONTA = 'aaaaaaaa-0000-4000-8000-000000000001';
const CUS = 'cus_FAKEboleto';
const SUB = 'sub_FAKEboleto';
const SUB_CARTAO = 'sub_FAKEcartao';
const DIA = 86_400;

type Obj = Record<string, any>;

const NOTA: BillingDetailsRow = {
  person_type: 'cpf',
  tax_id: '00000000000',
  legal_name: 'Pessoa Inventada',
  cep: '01001000',
  street: 'Rua Exemplo',
  number: '100',
  complement: 'Sala 1',
  district: 'Centro',
  city: 'São Paulo',
  state: 'SP',
  invoice_email: 'financeiro@example.com',
  cpf_cidade_confirmada_em: '2026-12-01T00:00:00Z',
};

// ---------------------------------------------------------------------------
// O Stripe em memória
// ---------------------------------------------------------------------------

interface Mundo {
  agora: number; // unix
  subs: Record<string, any>; // any: o fake lê por id sem conferir
  invoices: Record<string, any>;
  pis: Record<string, any>;
  chamadas: Array<[string, ...unknown[]]>;
  /** O próximo confirm falha com este erro (o formato do Stripe). */
  recusarCom?: Obj | null;
  /** O próximo subscriptions.create sai com cupom de 100%. */
  cupomTotal?: boolean;
}

function boletoEm(m: Mundo, pi: Obj, dias: number) {
  // O boleto vence às 23h59 de Brasília do último dia (medido no ensaio).
  const dia = diaDeBrasilia(new Date((m.agora + dias * DIA) * 1000));
  pi.status = 'requires_action';
  pi.last_payment_error = null;
  pi.next_action = {
    type: 'boleto_display_details',
    boleto_display_details: {
      number: '00000.00000 00000.000000 00000.000000 0 00000000000000',
      hosted_voucher_url: `https://payments.stripe.com/boleto/voucher/FAKE_${pi.id}_${dia}`,
      pdf: `https://payments.stripe.com/boleto/voucher/FAKE_${pi.id}_${dia}/pdf`,
      expires_at: Date.parse(`${dia}T23:59:59-03:00`) / 1000,
    },
  };
}

function fakeStripe(m: Mundo) {
  let n = 0;
  // Idempotência como no Stripe: a mesma chave devolve a mesma resposta, erro
  // inclusive; a mesma chave com outros parâmetros é recusada (medido em 2026-12-16).
  const idem = new Map<string, { params: string; ok?: unknown; erro?: unknown }>();
  const comChave = async <T,>(_nome: string, chave: string | undefined, params: unknown, fn: () => T): Promise<T> => {
    const p = JSON.stringify(params);
    const antes = chave ? idem.get(chave) : undefined;
    if (antes) {
      if (antes.params !== p) {
        throw Object.assign(new Error('Keys for idempotent requests can only be used with the same parameters'), { type: 'StripeIdempotencyError', statusCode: 400 });
      }
      if (antes.erro) throw antes.erro;
      return antes.ok as T;
    }
    try {
      const r = fn();
      if (chave) idem.set(chave, { params: p, ok: r });
      return r;
    } catch (erro) {
      if (chave) idem.set(chave, { params: p, erro });
      throw erro;
    }
  };
  const fatura = (subId: string, reason: string, collection: string): Obj => {
    const sub = m.subs[subId];
    const id = `in_FAKE${++n}`;
    const pi = { id: `pi_FAKE${n}`, status: 'requires_payment_method', payment_method_types: ['boleto'], invoice: id, last_payment_error: null, next_action: null };
    m.pis[pi.id] = pi;
    const total = sub._total ?? 49990;
    const inv: Obj = {
      id,
      status: total === 0 ? 'paid' : 'open',
      subscription: subId,
      customer: sub.customer,
      billing_reason: reason,
      collection_method: collection,
      amount_due: total,
      amount_paid: total === 0 ? 0 : 0,
      currency: 'brl',
      due_date: collection === 'send_invoice' ? m.agora + DIAS_PARA_PAGAR * DIA : null,
      created: m.agora,
      payment_intent: total === 0 ? null : pi.id,
      hosted_invoice_url: `https://invoice.stripe.com/i/FAKE${n}`,
      status_transitions: { paid_at: total === 0 ? m.agora : null },
      period_start: m.agora,
      period_end: m.agora + 30 * DIA,
      lines: { data: [{ type: 'subscription', period: { start: m.agora, end: m.agora + 30 * DIA } }] },
      subscription_details: { metadata: sub.metadata },
    };
    m.invoices[id] = inv;
    return inv;
  };
  const expandir = (inv: Obj) => ({ ...structuredClone(inv), payment_intent: inv.payment_intent ? structuredClone(m.pis[inv.payment_intent]) : null });

  const stripe = {
    subscriptions: {
      create: vi.fn(async (p: Obj, o?: Obj) =>
        comChave('subscriptions.create', o?.idempotencyKey, p, () => {
          m.chamadas.push(['subscriptions.create', p]);
          const id = `${SUB}${++n}`;
          const total = m.cupomTotal ? 0 : 49990;
          m.subs[id] = { id, status: 'incomplete', customer: p.customer, collection_method: p.collection_method, metadata: p.metadata, _total: total };
          const inv = fatura(id, 'subscription_create', 'charge_automatically');
          if (total === 0) m.subs[id].status = 'active';
          return { ...structuredClone(m.subs[id]), latest_invoice: expandir(inv) };
        })),
      retrieve: vi.fn(async (id: string) => {
        m.chamadas.push(['subscriptions.retrieve', id]);
        if (!m.subs[id]) throw Object.assign(new Error('No such subscription'), { code: 'resource_missing' });
        return structuredClone(m.subs[id]);
      }),
      update: vi.fn(async (id: string, p: Obj) => {
        m.chamadas.push(['subscriptions.update', id, p]);
        Object.assign(m.subs[id], p);
        return structuredClone(m.subs[id]);
      }),
      cancel: vi.fn(async (id: string) => {
        m.chamadas.push(['subscriptions.cancel', id]);
        m.subs[id].status = 'canceled';
        return structuredClone(m.subs[id]);
      }),
    },
    invoices: {
      retrieve: vi.fn(async (id: string) => {
        m.chamadas.push(['invoices.retrieve', id]);
        return expandir(m.invoices[id]);
      }),
    },
    paymentIntents: {
      confirm: vi.fn(async (id: string, p: Obj, o?: Obj) =>
        comChave('confirm', o?.idempotencyKey, p, () => {
          m.chamadas.push(['paymentIntents.confirm', id, p, o]);
          const pi = m.pis[id];
          if (pi.status !== 'requires_payment_method') {
            throw Object.assign(new Error('The Boleto PaymentIntent cannot be updated'), { code: 'payment_intent_unexpected_state', type: 'StripeInvalidRequestError' });
          }
          if (m.recusarCom) {
            const erro = m.recusarCom;
            m.recusarCom = null;
            throw Object.assign(new Error(erro.message), erro);
          }
          boletoEm(m, pi, p.payment_method_options.boleto.expires_after_days);
          return structuredClone(pi);
        })),
    },
  };

  /** Simulações do que o Stripe faz sozinho. */
  const acoes = {
    renovar(subId: string) {
      return fatura(subId, 'subscription_cycle', m.subs[subId].collection_method);
    },
    pagar(invId: string) {
      const inv = m.invoices[invId];
      inv.status = 'paid';
      inv.amount_paid = inv.amount_due;
      inv.status_transitions = { paid_at: m.agora };
      m.pis[inv.payment_intent].status = 'succeeded';
      m.pis[inv.payment_intent].next_action = null;
      const sub = m.subs[inv.subscription];
      if (sub.status === 'incomplete' || sub.status === 'past_due') sub.status = 'active';
    },
    vencerBoleto(invId: string) {
      const inv = m.invoices[invId];
      const pi = m.pis[inv.payment_intent];
      pi.status = 'requires_payment_method';
      pi.next_action = null;
      pi.last_payment_error = { code: 'payment_intent_payment_attempt_expired' };
      const sub = m.subs[inv.subscription];
      if (inv.billing_reason === 'subscription_create') {
        inv.status = 'void';
        pi.status = 'canceled';
        sub.status = 'incomplete_expired';
      } else {
        sub.status = 'past_due';
      }
    },
  };
  return { stripe, acoes };
}

/** public.boletos em memória, com a regra de boleto_gravar. */
function fakeBanco(m: Mundo) {
  const linhas = new Map<string, BoletoGravado>();
  const gravar = vi.fn(async (l: LinhaDoBoleto): Promise<BoletoGravado> => {
    const antes = linhas.get(l.p_invoice);
    const datas = datasDoVencimento(new Date(antes?.vence_em ?? l.p_vence_em));
    const novoBoleto = !!l.p_boleto_vence_em && l.p_boleto_vence_em !== (antes?.boleto_vence_em ?? null);
    const linha: BoletoGravado = {
      stripe_invoice_id: l.p_invoice,
      tenant_id: l.p_conta,
      stripe_subscription_id: l.p_assinatura,
      primeira: antes?.primeira ?? l.p_primeira,
      situacao: !antes || antes.situacao === 'aberto' ? l.p_situacao : antes.situacao,
      valor_centavos: l.p_valor_centavos,
      vence_em: antes?.vence_em ?? l.p_vence_em,
      em_atraso_desde: datas.emAtrasoDesde.toISOString(),
      bloqueia_em: datas.bloqueiaEm.toISOString(),
      stripe_payment_intent_id: l.p_payment_intent ?? antes?.stripe_payment_intent_id ?? null,
      boleto_numero: l.p_boleto_numero ?? antes?.boleto_numero ?? null,
      boleto_url: l.p_boleto_url ?? antes?.boleto_url ?? null,
      boleto_pdf: l.p_boleto_pdf ?? antes?.boleto_pdf ?? null,
      boleto_vence_em: l.p_boleto_vence_em ?? antes?.boleto_vence_em ?? null,
      geracoes: (antes?.geracoes ?? 0) + (novoBoleto ? 1 : 0),
      fatura_url: l.p_fatura_url ?? antes?.fatura_url ?? null,
    };
    linhas.set(l.p_invoice, linha);
    return structuredClone(linha);
  });
  const emAtraso = (agora: Date) =>
    [...linhas.values()].some((b) => b.situacao === 'aberto' && !b.primeira && Date.parse(b.em_atraso_desde) <= agora.getTime());
  const trava = (agora: Date) =>
    [...linhas.values()].some((b) => b.situacao === 'aberto' && !b.primeira && Date.parse(b.bloqueia_em) <= agora.getTime());
  return { linhas, gravar, emAtraso, trava };
}

function montar(inicio = '2026-12-14T15:00:00Z') {
  const m: Mundo = { agora: Date.parse(inicio) / 1000, subs: {}, invoices: {}, pis: {}, chamadas: [] };
  const { stripe, acoes } = fakeStripe(m);
  const banco = fakeBanco(m);
  const agora = () => new Date(m.agora * 1000);
  // public.boleto_recusas em memória.
  const recusas: LinhaDaRecusa[] = [];
  const registrarRecusa = vi.fn(async (l: LinhaDaRecusa) => { recusas.push(l); });
  const recusasDaFatura = vi.fn(async (id: string) => recusas.filter((r) => r.p_fatura === id).length);
  /** Os dados para a nota de agora (a pessoa corrige no meio do teste). */
  let nota = NOTA;
  const corrigir = (n: Partial<BillingDetailsRow>) => { nota = { ...nota, ...n }; };
  const webhookDeps = {
    stripe,
    contaDaAssinatura: vi.fn(async (_s: string, meta: string | null) => meta),
    dadosDaNota: vi.fn(async () => nota),
    recusasDaFatura,
    registrarRecusa,
    boletoDaFatura: vi.fn(async (id: string) => {
      const l = banco.linhas.get(id);
      return l ? { geracoes: l.geracoes, vence_em: l.vence_em } : null;
    }),
    gravar: banco.gravar,
    agora,
  };
  /** O Stripe manda o evento; o webhook relê e age. */
  const evento = (type: string, object: Obj, visto: { assinatura?: unknown } = {}) =>
    boletoNoWebhook({ type, data: { object } }, visto, webhookDeps);
  const avancar = (dias: number) => { m.agora += Math.round(dias * DIA); };
  const assinar = (extra: Partial<Parameters<typeof assinarPorBoleto>[1]> = {}) =>
    assinarPorBoleto(
      { stripe, gravar: banco.gravar, registrarRecusa },
      { contaId: CONTA, clienteId: CUS, itens: [{ price: 'price_FAKEplano', quantity: 1 }], codigoPromocional: null, pagador: nota, metadata: {}, chave: `convoflow-boleto-assinar:FAKE:${recusas.length}`, ...extra },
    );
  const boletoEmAberto = async (id: string) =>
    [...banco.linhas.values()].filter((b) => b.tenant_id === id && b.situacao === 'aberto').sort((a, b) => Number(a.primeira) - Number(b.primeira))[0] ?? null;
  const gerarNovo = () => gerarNovoBoleto({ stripe, boletoEmAberto, dadosDaNota: async () => nota, gravar: banco.gravar, recusasDaFatura, registrarRecusa, agora }, CONTA);
  return { recusas, registrarRecusa, corrigir, m, stripe, acoes, banco, evento, avancar, assinar, gerarNovo, agora, webhookDeps };
}

/** Os erros do Stripe, no formato medido no modo de teste. */
const INVALIDO = 'StripeInvalidRequestError';
const DOC_INVALIDO = { type: INVALIDO, code: 'tax_id_invalid', statusCode: 400, requestId: 'req_FAKE1', message: 'The provided Brazilian tax id does not appear to be valid. Please provide a valid CPF or CNPJ.' };
const CEP_INVALIDO = { type: INVALIDO, code: 'postal_code_invalid', statusCode: 400, requestId: 'req_FAKE2', message: 'Invalid postal code for Brazil.' };
const STRIPE_FORA = { type: 'StripeAPIError', statusCode: 500, requestId: 'req_FAKE3', message: 'An error occurred.' };
const DESCONHECIDO = { type: INVALIDO, code: 'codigo_novo', statusCode: 400, requestId: 'req_FAKE4', message: 'Something new.' };

const confirms = (m: Mundo) => m.chamadas.filter(([n]) => n === 'paymentIntents.confirm');

// ---------------------------------------------------------------------------
// 1. Regras puras
// ---------------------------------------------------------------------------

describe('datas (Brasília)', () => {
  // Os mesmos exemplos da suíte SQL (docs/teste_boleto.sql, linhas -- @data);
  // src/lib/billing/boletoSql.test.ts confere que as duas listas são iguais.
  it.each([
    ['2026-12-18T20:59:00Z', '2026-12-19T03:00:00.000Z', '2026-12-22T03:00:00.000Z'],
    ['2026-12-19T02:59:59Z', '2026-12-19T03:00:00.000Z', '2026-12-22T03:00:00.000Z'],
    ['2026-12-19T03:00:00Z', '2026-12-20T03:00:00.000Z', '2026-12-23T03:00:00.000Z'],
    ['2026-12-31T21:00:00Z', '2027-01-01T03:00:00.000Z', '2027-01-04T03:00:00.000Z'],
    ['2027-02-26T12:00:00Z', '2027-02-27T03:00:00.000Z', '2027-03-02T03:00:00.000Z'],
  ])('vence %s → atraso desde %s, bloqueia em %s', (vence, atraso, bloqueia) => {
    const d = datasDoVencimento(new Date(vence));
    expect(d.emAtrasoDesde.toISOString()).toBe(atraso);
    expect(d.bloqueiaEm.toISOString()).toBe(bloqueia);
  });

  it('validade da renovação: até o dia do vencimento, nunca menos de 1', () => {
    const agora = new Date('2026-12-14T16:00:00Z'); // 13h de Brasília
    expect(diasAteOVencimento(Date.parse('2026-12-19T15:00:00Z') / 1000, agora)).toBe(5);
    // Fatura finalizada às 22h de Brasília (01h UTC do dia seguinte): conta o dia de Brasília.
    expect(diasAteOVencimento(Date.parse('2026-12-20T01:00:00Z') / 1000, agora)).toBe(5);
    expect(diasAteOVencimento(Date.parse('2026-12-14T10:00:00Z') / 1000, agora)).toBe(1);
    expect(diasAteOVencimento(Date.parse('2026-12-01T10:00:00Z') / 1000, agora)).toBe(1);
  });
});

describe('dados do pagador', () => {
  it('vêm dos dados para a nota fiscal: documento, nome, email, endereço no Brasil', () => {
    expect(dadosDoPagador(NOTA)).toEqual({
      type: 'boleto',
      boleto: { tax_id: '00000000000' },
      billing_details: {
        name: 'Pessoa Inventada',
        email: 'financeiro@example.com',
        address: { line1: 'Rua Exemplo, 100', line2: 'Sala 1, Centro', city: 'São Paulo', state: 'SP', postal_code: '01001000', country: 'BR' },
      },
    });
  });
});

describe('o que o evento aponta', () => {
  it('fatura, assinatura e pagamento de boleto; pagamento de cartão fica de fora', () => {
    expect(ponteiroDoBoleto({ type: 'invoice.paid', data: { object: { id: 'in_FAKE1', subscription: SUB } } })).toEqual({ invoiceId: 'in_FAKE1', subscriptionId: SUB });
    expect(ponteiroDoBoleto({ type: 'customer.subscription.updated', data: { object: { id: SUB } } })).toEqual({ invoiceId: null, subscriptionId: SUB });
    expect(ponteiroDoBoleto({ type: 'payment_intent.payment_failed', data: { object: { payment_method_types: ['boleto'], invoice: 'in_FAKE1' } } })).toEqual({ invoiceId: 'in_FAKE1', subscriptionId: null });
    expect(ponteiroDoBoleto({ type: 'payment_intent.succeeded', data: { object: { payment_method_types: ['card'], invoice: 'in_FAKE1' } } })).toEqual({ invoiceId: null, subscriptionId: null });
    expect(ponteiroDoBoleto({ type: 'charge.refunded', data: { object: {} } })).toEqual({ invoiceId: null, subscriptionId: null });
  });
});

describe('a linha da fatura', () => {
  const base = { id: 'in_FAKE9', subscription: SUB, amount_due: 49990, hosted_invoice_url: 'https://invoice.stripe.com/i/FAKE9' };
  it('rascunho não grava; aberta, paga e anulada sim', () => {
    expect(linhaDaFatura({ ...base, status: 'draft', due_date: 1 }, CONTA)).toBeNull();
    expect(linhaDaFatura({ ...base, status: 'open', due_date: 1_800_000_000 }, CONTA)?.p_situacao).toBe('aberto');
    expect(linhaDaFatura({ ...base, status: 'paid', due_date: 1_800_000_000 }, CONTA)?.p_situacao).toBe('pago');
    expect(linhaDaFatura({ ...base, status: 'void', due_date: 1_800_000_000 }, CONTA)?.p_situacao).toBe('anulado');
    expect(linhaDaFatura({ ...base, status: 'uncollectible', due_date: 1_800_000_000 }, CONTA)?.p_situacao).toBe('aberto');
  });
  it('primeira fatura sem boleto ainda não grava (sem data não há o que vigiar)', () => {
    expect(linhaDaFatura({ ...base, status: 'open', billing_reason: 'subscription_create', due_date: null, payment_intent: { id: 'pi_FAKE', next_action: null } }, CONTA)).toBeNull();
  });
});

describe('precisa gerar o boleto da renovação?', () => {
  const pi = (extra: Obj = {}) => ({ id: 'pi_FAKE', status: 'requires_payment_method', last_payment_error: null, ...extra });
  const inv = (extra: Obj = {}) => ({ status: 'open', collection_method: 'send_invoice', amount_due: 49990, payment_intent: pi(), ...extra });
  it('fatura enviada, aberta, com valor, sem boleto ainda: sim', () => expect(precisaGerarBoleto(inv(), 0)).toBe(true));
  it('primeira fatura (cobrança automática): não, quem gera é o cobranca-boleto', () =>
    expect(precisaGerarBoleto(inv({ collection_method: 'charge_automatically' }), 0)).toBe(false));
  it('R$ 0 (cupom), paga, já gerado, ou boleto vencido: não', () => {
    expect(precisaGerarBoleto(inv({ amount_due: 0 }), 0)).toBe(false);
    expect(precisaGerarBoleto(inv({ status: 'paid' }), 0)).toBe(false);
    expect(precisaGerarBoleto(inv(), 1)).toBe(false);
    expect(precisaGerarBoleto(inv({ payment_intent: pi({ last_payment_error: { code: 'payment_intent_payment_attempt_expired' } }) }), 0)).toBe(false);
    expect(precisaGerarBoleto(inv({ payment_intent: pi({ status: 'requires_action' }) }), 0)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 2. Os cenários do pedido, contra o Stripe em memória
// ---------------------------------------------------------------------------

describe('primeiro boleto', () => {
  it('assinar: assinatura incompleta, só boleto, sem teste grátis, boleto de 5 dias, linha em aberto', async () => {
    const t = montar();
    const r = await t.assinar();
    expect(r.situacao).toBe('boleto');
    const criar = t.m.chamadas.find(([n]) => n === 'subscriptions.create')?.[1] as Obj;
    expect(criar).toMatchObject({
      collection_method: 'charge_automatically',
      payment_behavior: 'default_incomplete',
      payment_settings: { payment_method_types: ['boleto'], save_default_payment_method: 'off' },
      metadata: { tenant_id: CONTA, forma: 'boleto' },
    });
    expect(criar).not.toHaveProperty('trial_period_days');
    expect(criar).not.toHaveProperty('trial_end');
    const [, , params] = confirms(t.m)[0]!;
    expect((params as Obj).payment_method_options).toEqual({ boleto: { expires_after_days: VALIDADE_DO_BOLETO_DIAS } });
    if (r.situacao !== 'boleto') throw new Error('sem boleto');
    expect(r.boleto).toMatchObject({ primeira: true, situacao: 'aberto', geracoes: 1, valor_centavos: 49990 });
    expect(diaDeBrasilia(new Date(r.boleto.boleto_vence_em!))).toBe('2026-12-19');
    // A assinatura incompleta não libera a Conta (regra de sempre) e não há bloqueio de boleto.
    expect(t.m.subs[r.assinatura].status).toBe('incomplete');
    expect(t.banco.trava(new Date('2027-01-30T00:00:00Z'))).toBe(false);
  });

  it('pago: assinatura ativa e, no webhook, passa para fatura enviada com 5 dias; NFS-e só agora', async () => {
    const t = montar();
    const r = await t.assinar();
    if (r.situacao !== 'boleto') throw new Error('sem boleto');
    const inv = r.boleto.stripe_invoice_id;

    // NFS-e: enquanto o boleto não é pago, nenhuma cobrança é gravada.
    const nota = notaFake(t.m);
    expect(await recordChargeFromEvent({ type: 'invoice.payment_action_required', data: { object: { id: inv } } }, nota.deps)).toMatchObject({ result: 'not_charge_event' });
    expect(await recordChargeFromEvent({ type: 'invoice.payment_failed', data: { object: { id: inv } } }, nota.deps)).toMatchObject({ result: 'not_charge_event' });
    // Mesmo um "pago" fora de hora relê a fatura: aberta não grava.
    expect(await recordChargeFromEvent({ type: 'invoice.payment_succeeded', data: { object: { id: inv } } }, nota.deps)).toMatchObject({ result: 'not_paid' });
    expect(nota.linhas).toHaveLength(0);

    t.avancar(1);
    t.acoes.pagar(inv);
    const w = await t.evento('invoice.paid', { id: inv, subscription: r.assinatura });
    expect(w).toMatchObject({ resultado: 'feito', faturaEnviada: true, linha: { situacao: 'pago' } });
    expect(t.m.subs[r.assinatura]).toMatchObject({ status: 'active', collection_method: 'send_invoice', days_until_due: DIAS_PARA_PAGAR });

    expect(await recordChargeFromEvent({ type: 'invoice.paid', data: { object: { id: inv } } }, nota.deps)).toMatchObject({ result: 'recorded' });
    expect(nota.linhas).toHaveLength(1);
    expect(nota.linhas[0]).toMatchObject({ stripe_invoice_id: inv, amount_paid_cents: 49990, tenant_id: CONTA });

    // Reentrega e eventos repetidos: nada muda, nenhuma troca a mais.
    const updates = t.m.chamadas.filter(([n]) => n === 'subscriptions.update').length;
    await t.evento('invoice.paid', { id: inv, subscription: r.assinatura });
    await t.evento('customer.subscription.updated', { id: r.assinatura });
    expect(t.m.chamadas.filter(([n]) => n === 'subscriptions.update').length).toBe(updates);
    expect(t.banco.linhas.get(inv)).toMatchObject({ situacao: 'pago', geracoes: 1 });
  });

  it('vencido sem pagamento: fatura anulada, assinatura encerrada, a Conta pode assinar de novo', async () => {
    const t = montar();
    const r = await t.assinar();
    if (r.situacao !== 'boleto') throw new Error('sem boleto');
    t.avancar(6);
    t.acoes.vencerBoleto(r.boleto.stripe_invoice_id);
    await t.evento('invoice.voided', { id: r.boleto.stripe_invoice_id, subscription: r.assinatura });
    expect(t.banco.linhas.get(r.boleto.stripe_invoice_id)?.situacao).toBe('anulado');
    expect(t.m.subs[r.assinatura].status).toBe('incomplete_expired');
    // "Gerar novo" não existe para o primeiro boleto.
    await expect(t.gerarNovo()).rejects.toMatchObject({ status: 404, message: MSG_SEM_BOLETO });

    // Assinar de novo: outra assinatura, outro boleto (outra chave de tentativa).
    const de_novo = await t.assinar({ chave: 'convoflow-boleto-assinar:FAKE:1' });
    expect(de_novo.situacao).toBe('boleto');
    expect(de_novo.assinatura).not.toBe(r.assinatura);
  });

  it('primeiro boleto vencido antes de o Stripe encerrar: pede para esperar', async () => {
    const t = montar();
    const r = await t.assinar();
    if (r.situacao !== 'boleto') throw new Error('sem boleto');
    t.avancar(6); // o boleto venceu, o Stripe ainda não mandou nada
    await expect(t.gerarNovo()).rejects.toMatchObject({ status: 409, message: MSG_PRIMEIRO_VENCIDO_AGUARDE });
    t.acoes.vencerBoleto(r.boleto.stripe_invoice_id);
    await expect(t.gerarNovo()).rejects.toMatchObject({ status: 409, message: MSG_PRIMEIRO_VENCIDO });
    expect(t.banco.linhas.get(r.boleto.stripe_invoice_id)?.situacao).toBe('anulado');
  });

  it('clique duplo: a mesma chave devolve a mesma assinatura e o mesmo boleto', async () => {
    const t = montar();
    const a = await t.assinar();
    const b = await t.assinar();
    expect(b.assinatura).toBe(a.assinatura);
    expect(confirms(t.m)).toHaveLength(1);
  });

  it('cupom de 100%: nenhuma fatura a pagar, nenhum boleto, assinatura ativa e já em fatura enviada', async () => {
    const t = montar();
    t.m.cupomTotal = true;
    const r = await t.assinar({ codigoPromocional: 'promo_FAKE100' });
    expect(r.situacao).toBe('paga_sem_boleto');
    expect(confirms(t.m)).toHaveLength(0);
    expect(t.banco.linhas.size).toBe(0);
    const criar = t.m.chamadas.find(([n]) => n === 'subscriptions.create')?.[1] as Obj;
    expect(criar.discounts).toEqual([{ promotion_code: 'promo_FAKE100' }]);
    expect(t.m.subs[r.assinatura]).toMatchObject({ status: 'active', collection_method: 'send_invoice' });
  });

  it('documento recusado: cancela a assinatura sem boleto, diz o campo e guarda o motivo do Stripe', async () => {
    const t = montar();
    t.m.recusarCom = DOC_INVALIDO;
    await expect(t.assinar()).rejects.toMatchObject({ status: 422, code: 'pagador_recusado', message: expect.stringContaining('Confira o CPF ou CNPJ') });
    const sub = Object.values(t.m.subs)[0];
    expect(sub!.status).toBe('canceled');
    expect(t.banco.linhas.size).toBe(0);
    expect(t.recusas).toEqual([expect.objectContaining({
      p_conta: CONTA, p_momento: 'assinar', p_classe: 'pagador', p_campo: 'documento', p_codigo: 'tax_id_invalid',
      p_pedido: 'req_FAKE1', p_status: 400, p_fatura: expect.stringMatching(/^in_FAKE/), p_mensagem: DOC_INVALIDO.message,
    })]);
  });

  it('corrigiu o dado e tentou de novo na mesma hora: sai o boleto (outra chave de idempotência)', async () => {
    const t = montar();
    t.m.recusarCom = DOC_INVALIDO;
    await expect(t.assinar()).rejects.toMatchObject({ status: 422 });
    t.corrigir({ tax_id: '11111111111' });
    expect((await t.assinar()).situacao).toBe('boleto');
  });

  it.each([
    ['Stripe fora do ar', STRIPE_FORA, 503, 'Não é problema nos seus dados. Assine com cartão ou tente mais tarde.', 'nosso'],
    ['motivo desconhecido', DESCONHECIDO, 502, 'Ainda não sabemos o motivo', 'desconhecida'],
  ])('%s: não culpa o cliente, guarda o motivo, encerra a tentativa', async (_n, erro, status, frase, classe) => {
    const t = montar();
    t.m.recusarCom = erro;
    await expect(t.assinar()).rejects.toMatchObject({ status, message: expect.stringContaining(frase) });
    expect(Object.values(t.m.subs)[0]!.status).toBe('canceled');
    expect(t.recusas).toEqual([expect.objectContaining({ p_classe: classe, p_campo: null })]);
  });

  it('recusa já ao criar a assinatura (boleto não ativado): guardada, sem fatura; a do cupom não é recusa de boleto', async () => {
    const t = montar();
    t.stripe.subscriptions.create.mockRejectedValueOnce(Object.assign(new Error('The payment method type "boleto" is invalid. Please ensure the provided type is activated in your dashboard'), { type: INVALIDO, param: 'payment_settings[payment_method_types][0]' }));
    await expect(t.assinar()).rejects.toMatchObject({ status: 503, code: 'boleto_fora_do_stripe' });
    expect(t.recusas).toEqual([expect.objectContaining({ p_momento: 'assinar', p_classe: 'nosso', p_fatura: null })]);
    const cupom = Object.assign(new Error('This promotion code cannot be redeemed'), { type: INVALIDO });
    t.stripe.subscriptions.create.mockRejectedValueOnce(cupom);
    await expect(t.assinar()).rejects.toBe(cupom);
    expect(t.recusas).toHaveLength(1);
  });

  it('o banco não guardou o motivo: o cliente recebe a mesma frase', async () => {
    const t = montar();
    t.m.recusarCom = CEP_INVALIDO;
    t.registrarRecusa.mockRejectedValueOnce(new Error('banco fora'));
    await expect(t.assinar()).rejects.toMatchObject({ status: 422, message: expect.stringContaining('Confira o CEP') });
  });
});

/** A Conta paga o primeiro boleto e a assinatura vira fatura enviada. */
async function contaEmDia(t: ReturnType<typeof montar>) {
  const r = await t.assinar();
  if (r.situacao !== 'boleto') throw new Error('sem boleto');
  t.acoes.pagar(r.boleto.stripe_invoice_id);
  await t.evento('invoice.paid', { id: r.boleto.stripe_invoice_id, subscription: r.assinatura });
  return r.assinatura;
}

describe('renovação', () => {
  it('na fatura finalizada, gera o boleto até o dia do vencimento, uma vez só', async () => {
    const t = montar();
    const sub = await contaEmDia(t);
    t.avancar(30);
    const inv = t.acoes.renovar(sub);
    expect(inv.collection_method).toBe('send_invoice');

    // invoice.created chega antes (rascunho no Stripe real); aqui já aberta: gera.
    const w = await t.evento('invoice.finalized', { id: inv.id, subscription: sub });
    expect(w).toMatchObject({ resultado: 'feito', gerado: true, linha: { situacao: 'aberto', primeira: false, geracoes: 1 } });
    const [, , params, opts] = confirms(t.m).at(-1)!;
    expect((params as Obj).payment_method_options).toEqual({ boleto: { expires_after_days: 5 } });
    expect((opts as Obj).idempotencyKey).toBe(`convoflow-boleto:${inv.id}:1`);
    const linha = t.banco.linhas.get(inv.id)!;
    expect(diaDeBrasilia(new Date(linha.boleto_vence_em!))).toBe(diaDeBrasilia(new Date(inv.due_date * 1000)));

    // Os eventos que vêm depois (payment_action_required, payment_failed da emissão,
    // updated) não geram outro boleto.
    const antes = confirms(t.m).length;
    await t.evento('invoice.payment_action_required', { id: inv.id, subscription: sub });
    await t.evento('invoice.payment_failed', { id: inv.id, subscription: sub });
    await t.evento('payment_intent.requires_action', { payment_method_types: ['boleto'], invoice: inv.id });
    expect(confirms(t.m).length).toBe(antes);
    expect(t.banco.linhas.get(inv.id)?.geracoes).toBe(1);
  });

  it('duas entregas ao mesmo tempo: o Stripe recusa a segunda, ninguém quebra', async () => {
    const t = montar();
    const sub = await contaEmDia(t);
    t.avancar(30);
    const inv = t.acoes.renovar(sub);
    // A outra entrega gerou o boleto entre a nossa leitura e o nosso pedido.
    t.stripe.paymentIntents.confirm.mockImplementationOnce(async (id: string) => {
      boletoEm(t.m, t.m.pis[id]!, 5);
      throw Object.assign(new Error('The Boleto PaymentIntent cannot be updated'), { code: 'payment_intent_unexpected_state', type: 'StripeInvalidRequestError' });
    });
    const w = await t.evento('invoice.finalized', { id: inv.id, subscription: sub });
    expect(w).toMatchObject({ resultado: 'feito', gerado: false, linha: { situacao: 'aberto', geracoes: 1 } });
  });

  it('bloqueio 3 dias depois do vencimento e desbloqueio na hora do pagamento', async () => {
    const t = montar();
    const sub = await contaEmDia(t);
    t.avancar(30);
    const inv = t.acoes.renovar(sub);
    await t.evento('invoice.finalized', { id: inv.id, subscription: sub });
    const linha = t.banco.linhas.get(inv.id)!;
    const venceDia = diaDeBrasilia(new Date(inv.due_date * 1000));

    // No dia do vencimento: nem atraso, nem bloqueio.
    expect(t.banco.emAtraso(new Date(`${venceDia}T23:00:00-03:00`))).toBe(false);
    // Dia seguinte: em atraso (adicionais travados), ainda funcionando.
    t.acoes.vencerBoleto(inv.id);
    await t.evento('invoice.payment_failed', { id: inv.id, subscription: sub });
    const d1 = new Date(Date.parse(`${venceDia}T00:00:00-03:00`) + 1 * DIA * 1000 + 3600_000);
    expect(t.banco.emAtraso(d1)).toBe(true);
    expect(t.banco.trava(d1)).toBe(false);
    // 3º dia depois do vencimento, 23h59: ainda funciona.
    expect(t.banco.trava(new Date(Date.parse(`${venceDia}T23:59:00-03:00`) + 3 * DIA * 1000))).toBe(false);
    // 0h do 4º dia: trava.
    expect(t.banco.trava(new Date(Date.parse(`${venceDia}T00:00:00-03:00`) + 4 * DIA * 1000))).toBe(true);
    expect(linha.bloqueia_em).toBe(new Date(Date.parse(`${venceDia}T00:00:00-03:00`) + 4 * DIA * 1000).toISOString());

    // Paga atrasado (com um boleto novo, que o antigo venceu): desbloqueia na hora.
    t.avancar(10);
    const novo = await t.gerarNovo();
    expect(novo.situacao).toBe('novo');
    t.acoes.pagar(inv.id);
    await t.evento('invoice.paid', { id: inv.id, subscription: sub });
    expect(t.m.subs[sub]!.status).toBe('active');
    expect(t.banco.linhas.get(inv.id)?.situacao).toBe('pago');
    expect(t.banco.trava(new Date('2027-06-01T00:00:00Z'))).toBe(false);
    expect(t.banco.emAtraso(new Date('2027-06-01T00:00:00Z'))).toBe(false);
  });
});

describe('renovação recusada', () => {
  async function renovarCom(erro: Obj) {
    const t = montar();
    const sub = await contaEmDia(t);
    t.avancar(30);
    const inv = t.acoes.renovar(sub);
    t.m.recusarCom = erro;
    return { t, sub, inv };
  }

  it('dado do pagador: guarda e avisa, grava a mensalidade sem boleto, e o Gerente corrige e gera', async () => {
    const { t, sub, inv } = await renovarCom(CEP_INVALIDO);
    const w = await t.evento('invoice.finalized', { id: inv.id, subscription: sub });
    expect(w).toMatchObject({ resultado: 'feito', gerado: false, recusado: 'pagador', linha: { situacao: 'aberto', geracoes: 0, boleto_vence_em: null } });
    expect(t.recusas).toEqual([expect.objectContaining({ p_momento: 'renovacao', p_campo: 'cep', p_fatura: inv.id, p_codigo: 'postal_code_invalid' })]);
    expect(boletoParaTela(t.banco.linhas.get(inv.id)!, t.agora())).toMatchObject({ boleto_valendo: false, pode_gerar_novo: true });

    // Ainda errado: a tela diz o campo, e a recusa fica guardada como "gerar novo".
    t.m.recusarCom = CEP_INVALIDO;
    await expect(t.gerarNovo()).rejects.toMatchObject({ status: 422, message: expect.stringContaining('Confira o CEP') });
    expect(t.recusas.at(-1)).toMatchObject({ p_momento: 'gerar_novo', p_fatura: inv.id });
    // Corrigiu: sai o boleto, na mesma fatura.
    t.corrigir({ cep: '60000000' });
    const r = await t.gerarNovo();
    expect(r).toMatchObject({ situacao: 'novo', boleto: { stripe_invoice_id: inv.id, geracoes: 1 } });
  });

  it('problema nosso ou desconhecido: guarda, o evento falha e a entrega seguinte gera', async () => {
    for (const erro of [STRIPE_FORA, DESCONHECIDO]) {
      const { t, sub, inv } = await renovarCom(erro);
      await expect(t.evento('invoice.finalized', { id: inv.id, subscription: sub })).rejects.toMatchObject({ type: erro.type });
      expect(t.recusas).toHaveLength(1);
      expect(t.banco.linhas.has(inv.id)).toBe(false);
      const w = await t.evento('invoice.finalized', { id: inv.id, subscription: sub });
      expect(w).toMatchObject({ gerado: true, recusado: null, linha: { geracoes: 1 } });
    }
  });
});

describe('gerar novo boleto', () => {
  it('valendo: devolve o mesmo, sem pedir nada ao Stripe', async () => {
    const t = montar();
    const sub = await contaEmDia(t);
    t.avancar(30);
    const inv = t.acoes.renovar(sub);
    await t.evento('invoice.finalized', { id: inv.id, subscription: sub });
    const antes = confirms(t.m).length;
    const r = await t.gerarNovo();
    expect(r.situacao).toBe('mesmo');
    expect(confirms(t.m).length).toBe(antes);
  });

  it('vencido: outro na mesma fatura, 5 dias, geração 2, e a tela pode pedir de novo só depois de vencer', async () => {
    const t = montar();
    const sub = await contaEmDia(t);
    t.avancar(30);
    const inv = t.acoes.renovar(sub);
    await t.evento('invoice.finalized', { id: inv.id, subscription: sub });
    t.avancar(6);
    t.acoes.vencerBoleto(inv.id);
    expect(boletoParaTela(t.banco.linhas.get(inv.id)!, t.agora())).toMatchObject({ pode_gerar_novo: true, boleto_valendo: false });
    const r = await t.gerarNovo();
    expect(r).toMatchObject({ situacao: 'novo', boleto: { stripe_invoice_id: inv.id, geracoes: 2 } });
    const [, , params, opts] = confirms(t.m).at(-1)!;
    expect((params as Obj).payment_method_options).toEqual({ boleto: { expires_after_days: 5 } });
    expect((opts as Obj).idempotencyKey).toBe(`convoflow-boleto:${inv.id}:2`);
    expect(boletoParaTela(r.boleto, t.agora())).toMatchObject({ pode_gerar_novo: false, boleto_valendo: true });
    // O vencimento da FATURA não muda: o bloqueio segue a data original.
    expect(r.boleto.vence_em).toBe(new Date(inv.due_date * 1000).toISOString());
  });

  it('sem boleto em aberto: 404', async () => {
    const t = montar();
    await expect(t.gerarNovo()).rejects.toBeInstanceOf(BoletoError);
  });
});

describe('Loja extra ou adicional durante o atraso', () => {
  it('a pergunta ao banco: vencido trava; resposta errada do banco também trava (503)', async () => {
    const sim = { rpc: async () => ({ data: true, error: null }) };
    const nao = { rpc: async () => ({ data: false, error: null }) };
    const fora = { rpc: async () => ({ data: null, error: { message: 'x' } }) };
    await expect(contaComBoletoEmAtraso(sim, CONTA)).resolves.toBe(true);
    await expect(contaComBoletoEmAtraso(nao, CONTA)).resolves.toBe(false);
    await expect(contaComBoletoEmAtraso(fora, CONTA)).rejects.toMatchObject({ status: 503 });
  });

  it('depois de pago, a Loja extra entra proporcional na fatura seguinte, que vira o boleto seguinte', async () => {
    const t = montar();
    const sub = await contaEmDia(t);
    t.avancar(15);
    // O Stripe acumula o proporcional (create_prorations) e cobra na próxima fatura.
    t.m.subs[sub]!._total = 49990 + 9990 + 5156;
    t.avancar(15);
    const inv = t.acoes.renovar(sub);
    const w = await t.evento('invoice.finalized', { id: inv.id, subscription: sub });
    expect(w).toMatchObject({ gerado: true, linha: { valor_centavos: 65136 } });
  });
});

describe('cartão continua igual', () => {
  it('evento de assinatura de cartão: sai na primeira pergunta, sem chamar o Stripe (assinatura já relida)', async () => {
    const t = montar();
    t.m.subs[SUB_CARTAO] = { id: SUB_CARTAO, status: 'active', metadata: { tenant_id: CONTA }, collection_method: 'charge_automatically' };
    const visto = { assinatura: structuredClone(t.m.subs[SUB_CARTAO]) };
    for (const type of ['invoice.paid', 'invoice.payment_failed', 'invoice.finalized', 'customer.subscription.updated']) {
      const obj = type.startsWith('invoice.') ? { id: 'in_FAKEcartao', subscription: SUB_CARTAO } : { id: SUB_CARTAO };
      await expect(t.evento(type, obj, visto)).resolves.toEqual({ resultado: 'nao_e_boleto' });
    }
    await expect(t.evento('payment_intent.succeeded', { payment_method_types: ['card'], invoice: 'in_FAKEcartao' })).resolves.toEqual({ resultado: 'nao_e_boleto' });
    await expect(t.evento('checkout.session.completed', { mode: 'subscription', subscription: SUB_CARTAO })).resolves.toEqual({ resultado: 'nao_e_boleto' });
    expect(t.m.chamadas).toEqual([]);
    expect(t.banco.gravar).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// NFS-e: o registro de cobrança de sempre, sobre as faturas do mundo
// ---------------------------------------------------------------------------

function notaFake(m: Mundo) {
  const linhas: ChargeRow[] = [];
  const deps: ChargeDeps = {
    retrieveInvoice: async (id: string) => structuredClone({ ...m.invoices[id], charge: null }),
    retrieveCharge: async () => ({}),
    loadAccountBySubscriptionId: async () => CONTA,
    loadAccountById: async (id: string) => (id === CONTA ? id : null),
    loadAccountByCustomerId: async () => CONTA,
    insertChargeIfNew: async (row: ChargeRow) => {
      if (linhas.some((l) => l.stripe_invoice_id === row.stripe_invoice_id)) return 'exists';
      linhas.push(row);
      return 'inserted';
    },
    findInvoiceIdByCharge: async () => null,
    updateRefund: async () => 0,
  };
  return { deps, linhas };
}
