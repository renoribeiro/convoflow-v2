/**
 * Os Agentes de IA das Contas de uma Revenda: quem paga é a Revenda. O item
 * segue as Contas, ligar é proporcional e desligar não dá crédito, a sincronia
 * nunca é proporcional, o gasto repassado vai para a fatura da Revenda e a nota
 * dela diz os dois. "Stripe" em memória.
 */
import { describe, expect, it, vi } from 'vitest';
import { lancarUsos, type UsoPatch, type UsoPendente } from '../../../supabase/functions/_shared/agentes-ia-addon';
import {
  MSG_CONTA_SUSPENSA,
  MSG_OUTRA_REVENDA,
  MSG_REVENDA_SEM_ASSINATURA,
  mudarComplementoNaRevenda,
  type ContaDaRevenda,
} from '../../../supabase/functions/_shared/agentes-ia-revenda';
import { MSG_PAGAMENTO_PENDENTE, MSG_SEM_PRECO } from '../../../supabase/functions/_shared/agentes-ia-addon';
import { descricaoDaNotaDaRevenda, leituraDasLinhas, sincronizarUma, type DepsDaCobranca } from '../../../supabase/functions/_shared/revenda-cobranca';

const ALFA = 'acacacac-0000-4000-8000-000000000001';
const BETA = 'acacacac-0000-4000-8000-000000000002';
const CONTA = 'aaaaaaaa-0000-4000-8000-000000000001';
const PRODUTO = 'prod_FAKEia';
const PRECO = 'price_FAKEia';
const FIM = Date.parse('2026-12-31T00:00:00Z') / 1000;
const AGORA = new Date('2026-12-10T12:00:00Z');

type Item = { id: string; quantity: number; price: { id: string; product: string } };
function stripeFalso(itens: Item[] = [], extra: Record<string, unknown> = {}) {
  const sub = {
    id: 'sub_FAKEalfa', status: 'active', customer: 'cus_FAKEalfa', current_period_end: FIM,
    metadata: { convoflow_kind: 'revenda', revenda_id: ALFA }, items: { data: itens }, ...extra,
  };
  const ops: unknown[][] = [];
  const avulsos: Array<Record<string, unknown> & { id: string }> = [];
  return {
    sub, ops, avulsos,
    stripe: {
      subscriptions: { retrieve: vi.fn(async () => JSON.parse(JSON.stringify(sub))) },
      subscriptionItems: {
        create: vi.fn(async (p: { price: string; quantity: number; proration_behavior: string }) => {
          ops.push(['criar', p.quantity, p.proration_behavior]);
          itens.push({ id: 'si_FAKEia', quantity: p.quantity, price: { id: p.price, product: PRODUTO } });
        }),
        update: vi.fn(async (id: string, p: { quantity: number; proration_behavior: string }) => {
          ops.push(['quantidade', p.quantity, p.proration_behavior]);
          itens.find((i) => i.id === id)!.quantity = p.quantity;
        }),
        del: vi.fn(async (id: string, p: { proration_behavior: string }) => {
          ops.push(['tirar', id, p.proration_behavior]);
          itens.splice(itens.findIndex((i) => i.id === id), 1);
        }),
      },
      invoiceItems: {
        list: vi.fn(async () => ({ data: avulsos, has_more: false })),
        create: vi.fn(async (p: Record<string, unknown>) => {
          const novo = { ...p, id: `ii_FAKE${avulsos.length}` };
          avulsos.push(novo);
          return novo;
        }),
      },
    },
  };
}
const item = (quantity: number, id = 'si_FAKEia'): Item => ({ id, quantity, price: { id: PRECO, product: PRODUTO } });
const conta = (mudou: Partial<ContaDaRevenda> = {}): ContaDaRevenda => ({
  id: CONTA, kind: 'account', revenda_id: ALFA, suspensa: false, cobrado: false, ate: null, assinatura: 'sub_FAKEalfa', situacao: 'active', ...mudou,
});
function deps(f: ReturnType<typeof stripeFalso>, outras = 0, precoId: string | null = PRECO) {
  const gravado: Array<{ cobrado: boolean; ate?: string | null }> = [];
  return {
    gravado,
    d: {
      stripe: f.stripe, produtoId: PRODUTO, precoId, outrasContas: async () => outras, now: () => AGORA,
      saveConta: async (_id: string, p: { cobrado: boolean; ate?: string | null }) => void gravado.push(p),
    },
  };
}

describe('ligar e desligar numa Conta da Revenda', () => {
  it('a primeira Conta: o item nasce na assinatura da Revenda, proporcional', async () => {
    const f = stripeFalso();
    const { d, gravado } = deps(f);
    expect(await mudarComplementoNaRevenda(d, conta(), true)).toEqual({ cobrado: true, ate: null });
    expect(f.ops).toEqual([['criar', 1, 'create_prorations']]);
    expect(gravado).toEqual([{ cobrado: true, ate: null }]);
  });

  it('a segunda Conta só sobe a quantidade; ligar de novo não muda nada', async () => {
    const f = stripeFalso([item(1)]);
    const { d } = deps(f, 1);
    await mudarComplementoNaRevenda(d, conta(), true);
    await mudarComplementoNaRevenda(d, conta({ cobrado: true }), true);
    expect(f.ops).toEqual([['quantidade', 2, 'create_prorations']]);
  });

  it('desligar: sem crédito, e funciona até o fim do mês pago', async () => {
    const f = stripeFalso([item(2)]);
    const { d } = deps(f, 1);
    expect(await mudarComplementoNaRevenda(d, conta({ cobrado: true }), false)).toEqual({ cobrado: false, ate: '2026-12-31T00:00:00.000Z' });
    expect(f.ops).toEqual([['quantidade', 1, 'none']]);
  });

  it('a última Conta tira o item; religar no mês pago não cobra o pedaço', async () => {
    const f = stripeFalso([item(1)]);
    const { d } = deps(f);
    const { ate } = await mudarComplementoNaRevenda(d, conta({ cobrado: true }), false);
    await mudarComplementoNaRevenda(d, conta({ ate }), true);
    expect(f.ops).toEqual([['tirar', 'si_FAKEia', 'none'], ['criar', 1, 'none']]);
  });

  it('item duplicado: fica um só', async () => {
    const f = stripeFalso([item(1), item(1, 'si_FAKEdois')]);
    await mudarComplementoNaRevenda(deps(f).d, conta({ cobrado: true }), true);
    expect(f.ops).toEqual([['tirar', 'si_FAKEdois', 'none']]);
  });

  it.each([
    ['sem assinatura da Revenda', conta({ assinatura: null, situacao: null }), {}, PRECO, MSG_REVENDA_SEM_ASSINATURA],
    ['Revenda em atraso', conta({ situacao: 'past_due' }), {}, PRECO, MSG_PAGAMENTO_PENDENTE],
    ['sem preço salvo', conta(), {}, null, MSG_SEM_PRECO],
    ['Conta suspensa pela Revenda', conta({ suspensa: true }), {}, PRECO, MSG_CONTA_SUSPENSA],
    ['assinatura de outra Revenda', conta(), { metadata: { revenda_id: BETA } }, PRECO, MSG_OUTRA_REVENDA],
    ['assinatura encerrada no Stripe', conta(), { status: 'canceled' }, PRECO, MSG_REVENDA_SEM_ASSINATURA],
  ])('recusa: %s', async (_nome, c, extra, preco, frase) => {
    const f = stripeFalso([], extra);
    const { d, gravado } = deps(f, 0, preco);
    await expect(mudarComplementoNaRevenda(d, c, true)).rejects.toThrow(frase);
    expect(f.ops).toEqual([]);
    expect(gravado).toEqual([]);
  });
});

describe('a sincronia da Revenda', () => {
  const marca = { id: 'si_FAKEm', quantity: 1, price: { id: 'price_FAKEmarca', product: 'prod_FAKEmarca' } };
  const contas = { id: 'si_FAKEc', quantity: 3, price: { id: 'price_FAKEatacado', product: 'prod_FAKEconta' } };
  const rodar = (f: ReturnType<typeof stripeFalso>, agentes: { produtoId: string | null; precoId: string | null; contas: number } | null) =>
    sincronizarUma(
      {
        stripe: f.stripe, db: { rpc: async () => ({ data: true, error: null }) } as unknown as DepsDaCobranca['db'], precoMarca: 'price_FAKEmarca',
        produtoConta: 'prod_FAKEconta', portalConfig: null, siteUrl: '', usuarioId: null, agora: () => AGORA, agentesIa: async () => agentes,
      },
      { revenda_id: ALFA, stripe_subscription_id: 'sub_FAKEalfa', atacado_price_id: 'price_FAKEatacado', pedido_em: null, contas: 3 },
    );

  it('Conta suspensa: a quantidade dos Agentes de IA desce sem proporcional; os outros itens ficam', async () => {
    const f = stripeFalso([marca, contas, item(2)]);
    expect((await rodar(f, { produtoId: PRODUTO, precoId: PRECO, contas: 1 })).resultado).toBe('sincronizada');
    await rodar(f, { produtoId: PRODUTO, precoId: PRECO, contas: 1 });
    expect(f.ops).toEqual([['quantidade', 1, 'none']]);
  });

  it('sem produto, ou com o banco ainda sem a fase 5: nada muda', async () => {
    const f = stripeFalso([marca, contas]);
    await rodar(f, { produtoId: null, precoId: null, contas: 0 });
    await rodar(f, null);
    expect(f.ops).toEqual([]);
  });
});

describe('o gasto repassado na fatura da Revenda', () => {
  const uso: UsoPendente = {
    id: 'bbbbbbbb-0000-4000-8000-000000000001', conta_id: CONTA, conta: 'Cliente Exemplo', loja: 'Loja Centro', mes: '2026-11-01',
    valor_centavos: 1234, tentativas: 0, dono: 'revenda', dono_id: ALFA, assinatura: 'sub_FAKEalfa',
  };
  const lancar = async (f: ReturnType<typeof stripeFalso>, u = uso) => {
    const patches: UsoPatch[] = [];
    const r = await lancarUsos({ stripe: f.stripe, produtoUsoId: 'prod_FAKEuso', pendentes: async () => [u], atualizar: async (_id, p) => void patches.push(p) });
    return { r, patches };
  };

  it('entra uma vez só, com o nome da Conta; repetir não duplica', async () => {
    const f = stripeFalso();
    await lancar(f);
    expect((await lancar(f)).r).toMatchObject({ lancados: 1, erros: 0 });
    expect(f.avulsos).toHaveLength(1);
    expect(f.avulsos[0]).toMatchObject({ customer: 'cus_FAKEalfa', subscription: 'sub_FAKEalfa', description: 'Uso do Agente de IA. Cliente Exemplo, Loja Centro, novembro de 2026' });
  });

  it('assinatura de outra Revenda: não cobra', async () => {
    const f = stripeFalso();
    expect((await lancar(f, { ...uso, dono_id: BETA })).r).toMatchObject({ lancados: 0, erros: 1 });
    expect(f.avulsos).toEqual([]);
  });
});

describe('a nota da Revenda', () => {
  const periodo = { start: Date.parse('2026-12-01T03:00:00Z') / 1000, end: Date.parse('2027-01-01T03:00:00Z') / 1000 };
  const linhas = [
    { amount: 1234, quantity: 1, price: { id: 'price_FAKEavulso', product: 'prod_FAKEuso' }, metadata: { convoflow_kind: 'agentes_ia_uso' }, period: { start: 1, end: 2 } },
    { amount: 5000, quantity: 1, price: { id: 'price_FAKEavulso', product: 'prod_FAKEuso' }, metadata: { convoflow_kind: 'agentes_ia_uso' }, period: { start: 1, end: 2 } },
    { amount: 29900, quantity: 1, price: { id: 'price_FAKEmarca', product: 'prod_FAKEmarca' }, period: periodo },
    { amount: 9980, quantity: 2, price: { id: 'price_FAKEatacado', product: 'prod_FAKEconta' } },
    { amount: 19400, quantity: 2, price: { id: PRECO, product: PRODUTO } },
  ];
  const ler = (data: unknown[]) =>
    leituraDasLinhas({ lines: { data } }, { produtoConta: 'prod_FAKEconta', precoMarca: 'price_FAKEmarca', produtoAgentesIa: PRODUTO });

  it('diz o complemento e o gasto, sem mexer nas Contas nem no período', () => {
    const l = ler(linhas);
    expect(l).toMatchObject({ contas: 2, proporcional: false, agentesIa: { contas: 2, cobrado: true, ajuste: false, usoCentavos: 6234 } });
    expect(descricaoDaNotaDaRevenda(l)).toBe(
      'Licença de uso do software ConvoFlow para revenda com marca própria, assinatura mensal com taxa da marca de R$ 299,00. ' +
        'Período de 01/12/2026 a 31/12/2026. Contas de cliente cobradas: 2, a R$ 49,90 cada. Agentes de IA: 2 Contas. Uso do Agente de IA: R$ 62,34.',
    );
  });

  it('ligado no meio do mês: diz o ajuste; sem Agentes de IA, o texto é o de sempre', () => {
    const meio = ler([...linhas.slice(2, 4), { amount: 4700, quantity: 1, proration: true, price: { id: PRECO, product: PRODUTO } }]);
    expect(descricaoDaNotaDaRevenda(meio)).toMatch(/Agentes de IA\. Inclui ajuste proporcional dos Agentes de IA\.$/);
    expect(descricaoDaNotaDaRevenda(ler(linhas.slice(2, 4)))).not.toContain('Agente');
  });
});
