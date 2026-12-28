/**
 * Nunca uma segunda assinatura com a primeira viva (supabase/functions/_shared/
 * assinatura-viva.ts), no cartão (create-checkout-session) e no boleto
 * (cobranca-boleto › assinar). E a fatura que sobrou de uma assinatura
 * encerrada não é cobrada sozinha no cartão novo.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assinaturaAindaViva,
  assinaturaQueImpede,
  conferirAntesDeAssinarDeNovo,
  faturasParaNaoCobrarSozinho,
  MSG_ASSINATURA_VIVA,
  type AssinaturaResumida,
  type AssinaturasNoStripe,
  type FaturaResumida,
} from '../../../supabase/functions/_shared/assinatura-viva';

function stripeFalso(assinaturas: AssinaturaResumida[], faturas: FaturaResumida[] = [], falhar: 'lista' | 'faturas' | null = null) {
  const desligadas: string[] = [];
  const porta: AssinaturasNoStripe = {
    listarAssinaturas: async () => {
      if (falhar === 'lista') throw new Error('stripe fora');
      return assinaturas;
    },
    listarFaturasAbertas: async () => {
      if (falhar === 'faturas') throw new Error('stripe fora');
      return faturas;
    },
    desligarCobrancaAutomatica: async (id) => {
      desligadas.push(id);
    },
  };
  return { porta, desligadas };
}

describe('qual assinatura ainda cobra', () => {
  it.each([
    ['active', true], ['trialing', true], ['past_due', true], ['unpaid', true], ['incomplete', true], ['paused', true],
    ['canceled', false], ['incomplete_expired', false], [null, false],
  ] as const)('%s → %s', (status, viva) => {
    expect(assinaturaAindaViva(status)).toBe(viva);
  });
});

describe('a assinatura antiga impede uma nova', () => {
  it('mensalidade em aberto (past_due ou unpaid): manda pagar, não assinar de novo', () => {
    expect(assinaturaQueImpede([{ id: 'sub_a', status: 'unpaid' }])?.mensagem).toBe(MSG_ASSINATURA_VIVA.pendente);
    expect(assinaturaQueImpede([{ id: 'sub_a', status: 'past_due' }])?.mensagem).toBe(MSG_ASSINATURA_VIVA.pendente);
  });

  it('primeiro pagamento ainda não terminou', () => {
    expect(assinaturaQueImpede([{ id: 'sub_a', status: 'incomplete' }])?.mensagem).toBe(MSG_ASSINATURA_VIVA.incompleta);
  });

  it('a linha da Conta atrasada, mas o Stripe já ativo: reconferir', () => {
    expect(assinaturaQueImpede([{ id: 'sub_a', status: 'active' }])?.mensagem).toBe(MSG_ASSINATURA_VIVA.ativa);
  });

  it('só encerradas: libera', () => {
    expect(assinaturaQueImpede([{ id: 'sub_a', status: 'canceled' }, { id: 'sub_b', status: 'incomplete_expired' }])).toBeNull();
  });
});

describe('conferir antes de assinar de novo', () => {
  it('Conta que nunca teve cliente no Stripe: nada a conferir', async () => {
    const { porta } = stripeFalso([], [], 'lista');
    expect(await conferirAntesDeAssinarDeNovo(porta, null)).toEqual({ ok: true, faturasDesligadas: 0 });
  });

  it('com assinatura viva: 409 assinatura_viva, e nenhuma fatura é tocada', async () => {
    const { porta, desligadas } = stripeFalso(
      [{ id: 'sub_FAKEvelha', status: 'unpaid' }],
      [{ id: 'in_FAKE1', status: 'open', auto_advance: true, subscription: 'sub_FAKEvelha' }],
    );
    const r = await conferirAntesDeAssinarDeNovo(porta, 'cus_FAKE1');
    expect(r).toMatchObject({ ok: false, status: 409, codigo: 'assinatura_viva', assinaturaStatus: 'unpaid' });
    expect(desligadas).toEqual([]);
  });

  it('Stripe sem resposta: recusa (503), na dúvida não cobra duas vezes', async () => {
    expect(await conferirAntesDeAssinarDeNovo(stripeFalso([], [], 'lista').porta, 'cus_FAKE1')).toMatchObject({ ok: false, status: 503, codigo: 'stripe_sem_resposta' });
    expect(await conferirAntesDeAssinarDeNovo(stripeFalso([], [], 'faturas').porta, 'cus_FAKE1')).toMatchObject({ ok: false, status: 503 });
  });

  it('assinatura antiga cancelada com fatura em aberto: a fatura deixa de ser cobrada sozinha', async () => {
    const { porta, desligadas } = stripeFalso(
      [{ id: 'sub_FAKEvelha', status: 'canceled' }],
      [
        { id: 'in_FAKEaberta', status: 'open', auto_advance: true, subscription: 'sub_FAKEvelha' },
        { id: 'in_FAKEjaDesligada', status: 'open', auto_advance: false, subscription: 'sub_FAKEvelha' },
      ],
    );
    const r = await conferirAntesDeAssinarDeNovo(porta, 'cus_FAKE1');
    expect(r).toEqual({ ok: true, faturasDesligadas: 1 });
    expect(desligadas).toEqual(['in_FAKEaberta']);
  });

  it('fatura de assinatura viva nunca é desligada (não chega aqui, mas a regra é pura)', () => {
    expect(
      faturasParaNaoCobrarSozinho(
        [{ id: 'in_FAKE1', status: 'open', auto_advance: true, subscription: 'sub_FAKEviva' }],
        [{ id: 'sub_FAKEviva', status: 'active' }],
      ),
    ).toEqual([]);
  });
});

describe('as duas portas de assinar usam a conferência', () => {
  const ler = (f: string) => readFileSync(resolve(__dirname, '../../../supabase/functions', f), 'utf8');

  it.each(['create-checkout-session/index.ts', 'cobranca-boleto/index.ts'])('%s confere antes de criar a assinatura', (f) => {
    const s = ler(f);
    const conferencia = s.indexOf('conferirAntesDeAssinarDeNovo(portaDoStripe(stripe)');
    expect(conferencia).toBeGreaterThan(0);
    const cria = f.startsWith('create') ? s.indexOf('stripe.checkout.sessions.create') : s.indexOf('await assinarPorBoleto(');
    expect(cria).toBeGreaterThan(conferencia);
  });
});
