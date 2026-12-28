/**
 * Boleto, sessão 3: o que as telas recebem e dizem.
 *
 *   servidor  estadoParaTela (cobranca-boleto › estado) e boletoForaDoStripe
 *   tela      situacaoDoBoleto (as palavras do selo, dias até o bloqueio,
 *             adicionais travados), lerEstado e o resumo do Faturamento.
 *
 * As datas são as do banco (datasDoVencimento é a cópia testada contra o SQL em
 * boleto.test.ts). Ids do Stripe com FAKE; UUIDs óbvios.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { functions: { invoke: vi.fn() } } }));

import {
  boletoParaTela,
  datasDoVencimento,
  estadoParaTela,
  type BoletoDaConta,
} from '../../../supabase/functions/_shared/boleto';
import {
  diasAteOBloqueio,
  lerEstado,
  situacaoDoBoleto,
  TEXTO_SEM_TESTE,
  type EstadoDoBoleto,
} from '@/lib/billing/boletoNaTela';
import { resumoDosBoletos, rotuloDoBoleto, type LinhaDoPainel } from '@/lib/billing/boletosAdmin';
import { BOLETO_NA_AJUDA } from '@/lib/billing/boletoAjuda';
import { FEATURE_HELP, getHelpEntries } from '@/lib/help/featureHelp';

const CONTA = 'aaaaaaaa-0000-4000-8000-000000000001';
const SUB = 'sub_FAKEatual';

/** Uma linha de public.boletos; vence ao meio dia de Brasília do dia dado. */
function linha(p: Partial<BoletoDaConta> & { dia: string }): BoletoDaConta {
  const vence = new Date(`${p.dia}T12:00:00-03:00`);
  const { emAtrasoDesde, bloqueiaEm } = datasDoVencimento(vence);
  return {
    stripe_invoice_id: `in_FAKE${p.dia.replace(/-/g, '')}`,
    tenant_id: CONTA,
    stripe_subscription_id: SUB,
    primeira: false,
    situacao: 'aberto',
    valor_centavos: 49990,
    vence_em: vence.toISOString(),
    em_atraso_desde: emAtrasoDesde.toISOString(),
    bloqueia_em: bloqueiaEm.toISOString(),
    stripe_payment_intent_id: 'pi_FAKE',
    boleto_numero: '00000.00000 00000.000000 00000.000000 0 00000000000000',
    boleto_url: 'https://payments.stripe.com/boleto/FAKE',
    boleto_pdf: 'https://payments.stripe.com/boleto/FAKE/pdf',
    boleto_vence_em: new Date(`${p.dia}T23:59:00-03:00`).toISOString(),
    geracoes: 1,
    fatura_url: 'https://invoice.stripe.com/i/FAKE',
    pago_em: null,
    created_at: new Date(`${p.dia}T08:00:00-03:00`).toISOString(),
    ...p,
  };
}

/** Meio dia de Brasília de um dia. */
const dia = (d: string) => new Date(`${d}T12:00:00-03:00`);

describe('estadoParaTela (servidor)', () => {
  it('sem linhas: nada a mostrar, só a liberação', () => {
    expect(estadoParaTela([], null, false, dia('2026-12-10'))).toEqual({
      liberado: false, forma: null, boleto: null, ultimo: null, em_atraso: false, bloqueado: false, renovacoes_em_aberto: 0,
    });
    expect(estadoParaTela([], SUB, true, dia('2026-12-10')).liberado).toBe(true);
  });

  it('mensalidade do dia 10: em dia, depois em atraso (dia 11), depois bloqueada (dia 14 à 0h)', () => {
    const l = [linha({ dia: '2026-12-10' })];
    const r10 = estadoParaTela(l, SUB, true, dia('2026-12-10'));
    expect(r10).toMatchObject({ forma: 'boleto', em_atraso: false, bloqueado: false });
    expect(r10.boleto).toMatchObject({ boleto_valendo: true, pode_gerar_novo: false });
    expect(estadoParaTela(l, SUB, true, dia('2026-12-11'))).toMatchObject({ em_atraso: true, bloqueado: false });
    expect(estadoParaTela(l, SUB, true, new Date('2026-12-13T23:59:00-03:00')).bloqueado).toBe(false);
    expect(estadoParaTela(l, SUB, true, new Date('2026-12-14T00:00:00-03:00')).bloqueado).toBe(true);
  });

  it('primeiro boleto: nunca atraso nem bloqueio, mesmo vencido', () => {
    const l = [linha({ dia: '2026-12-01', primeira: true })];
    const r = estadoParaTela(l, null, true, dia('2026-12-20'));
    expect(r).toMatchObject({ forma: 'boleto', em_atraso: false, bloqueado: false });
    expect(r.boleto).toMatchObject({ primeira: true, bloqueia_em: null, pode_gerar_novo: false });
  });

  it('conta os boletos de mensalidade em aberto (o primeiro boleto não conta)', () => {
    const l = [
      linha({ dia: '2026-12-20', primeira: true, stripe_invoice_id: 'in_FAKEp' }),
      linha({ dia: '2026-11-10', stripe_invoice_id: 'in_FAKEb' }),
      linha({ dia: '2026-12-10', stripe_invoice_id: 'in_FAKEa' }),
      linha({ dia: '2026-10-10', stripe_invoice_id: 'in_FAKEc', situacao: 'pago' }),
    ];
    expect(estadoParaTela(l, SUB, true, dia('2026-12-20')).renovacoes_em_aberto).toBe(2);
  });

  it('mostra a mensalidade antes da primeira e a mais antiga primeiro', () => {
    const l = [
      linha({ dia: '2026-12-20', primeira: true, stripe_invoice_id: 'in_FAKEp' }),
      linha({ dia: '2026-12-18', stripe_invoice_id: 'in_FAKEb' }),
      linha({ dia: '2026-12-10', stripe_invoice_id: 'in_FAKEa' }),
    ];
    expect(estadoParaTela(l, SUB, true, dia('2026-12-11')).boleto?.vence_em).toBe(l[2]!.vence_em);
  });

  it('pago: sem boleto em aberto, o último é o pago; boleto de outra assinatura não conta como forma', () => {
    const pago = linha({ dia: '2026-12-10', situacao: 'pago', pago_em: dia('2026-12-09').toISOString() });
    expect(estadoParaTela([pago], SUB, true, dia('2026-12-12'))).toMatchObject({
      forma: 'boleto', boleto: null, em_atraso: false, bloqueado: false, ultimo: { situacao: 'pago' },
    });
    expect(estadoParaTela([pago], 'sub_FAKEcartao', true, dia('2026-12-12')).forma).toBeNull();
  });

  it('boleto de assinatura encerrada não tranca nem aparece para quem assinou de novo', () => {
    const velho = linha({ dia: '2026-10-10', stripe_subscription_id: 'sub_FAKEvelha', stripe_invoice_id: 'in_FAKEvelha' });
    // Assinou de novo (cartão ou boleto): a assinatura da Conta é outra.
    expect(estadoParaTela([velho], SUB, true, dia('2026-12-10'), 'active')).toMatchObject({
      forma: null, boleto: null, em_atraso: false, bloqueado: false,
    });
    // Ainda não assinou: a velha está encerrada, pagar o boleto dela não reativa nada.
    expect(estadoParaTela([velho], 'sub_FAKEvelha', true, dia('2026-12-10'), 'canceled')).toMatchObject({
      boleto: null, em_atraso: false, bloqueado: false,
    });
    // Primeiro boleto da assinatura nova em aberto: é ele que aparece, não o velho.
    const novo = linha({ dia: '2026-12-15', primeira: true, stripe_subscription_id: 'sub_FAKEnova', stripe_invoice_id: 'in_FAKEnova' });
    expect(estadoParaTela([velho, novo], 'sub_FAKEvelha', true, dia('2026-12-12'), 'canceled').boleto).toMatchObject({ primeira: true });
    // Assinatura viva em atraso: continua trancando como sempre.
    expect(estadoParaTela([velho], 'sub_FAKEvelha', true, dia('2026-12-10'), 'past_due')).toMatchObject({ em_atraso: true, bloqueado: true });
  });

  it('não entrega id do Stripe para a tela', () => {
    const r = estadoParaTela([linha({ dia: '2026-12-10' })], SUB, true, dia('2026-12-10'));
    expect(JSON.stringify(r)).not.toMatch(/in_FAKE|sub_FAKE|pi_FAKE/);
  });
});

describe('checkout do cartão', () => {
  it('nunca oferece boleto, mesmo com a chave Boleto ligada no painel do Stripe', () => {
    const fonte = fs.readFileSync(path.resolve('supabase/functions/create-checkout-session/index.ts'), 'utf8');
    expect(fonte).toContain('excluded_payment_method_types: ["boleto"]');
  });
});

/** Estado como a edge function devolve, a partir das linhas. */
function estado(linhas: BoletoDaConta[], agora: Date, assinatura: string | null = SUB): EstadoDoBoleto {
  return lerEstado(JSON.parse(JSON.stringify(estadoParaTela(linhas, assinatura, true, agora)))) as EstadoDoBoleto;
}

describe('situacaoDoBoleto (tela)', () => {
  it('sem estado ou sem boleto: nada', () => {
    expect(situacaoDoBoleto(null)).toBeNull();
    expect(situacaoDoBoleto(estado([], dia('2026-12-10')))).toBeNull();
  });

  it('as quatro situações da mensalidade, nas palavras do pedido', () => {
    const l = [linha({ dia: '2026-12-10' })];
    const no10 = situacaoDoBoleto(estado(l, dia('2026-12-10')), { agora: dia('2026-12-10'), temAssinatura: true });
    expect(no10).toMatchObject({ chave: 'aguardando', titulo: 'Boleto aguardando pagamento', adicionaisTravados: false });
    expect(no10?.bloqueio).toMatchObject({ dias: 4, data: '14/12/2026' });

    const no11 = situacaoDoBoleto(estado(l, dia('2026-12-11')), { agora: dia('2026-12-11'), temAssinatura: true });
    expect(no11).toMatchObject({ chave: 'vencido', titulo: 'Boleto vencido, gere um novo', adicionaisTravados: true });
    // Achado C25: o boleto novo vale 5 dias, mas o bloqueio não anda junto.
    expect(no11?.descricao).toContain('o dia do bloqueio não muda');
    expect(no11?.bloqueio?.frase).toBe('Faltam 3 dias para o bloqueio: sem pagamento, o acesso da Conta é bloqueado à 0h de 14/12/2026.');

    const no13 = situacaoDoBoleto(estado(l, dia('2026-12-13')), { agora: dia('2026-12-13'), temAssinatura: true });
    expect(no13?.bloqueio?.frase).toMatch(/^Hoje é o último dia/);

    const no14 = situacaoDoBoleto(estado(l, dia('2026-12-14')), { agora: dia('2026-12-14'), temAssinatura: true });
    expect(no14).toMatchObject({ chave: 'bloqueado', titulo: 'Acesso bloqueado por falta de pagamento', bloqueio: null, adicionaisTravados: true });

    const pago = [linha({ dia: '2026-12-10', situacao: 'pago', pago_em: dia('2026-12-12').toISOString() })];
    expect(situacaoDoBoleto(estado(pago, dia('2026-12-12')), { temAssinatura: true })).toMatchObject({
      chave: 'pago', titulo: 'Pago', tom: 'success',
    });
  });

  it('bloqueado: diz que o acesso só volta com TODOS os boletos de mensalidade pagos', () => {
    const um = [linha({ dia: '2026-12-10' })];
    const s1 = situacaoDoBoleto(estado(um, dia('2026-12-14')), { agora: dia('2026-12-14'), temAssinatura: true });
    expect(s1?.descricao).toContain('O acesso volta quando todos os boletos de mensalidade vencidos estiverem pagos');

    const dois = [linha({ dia: '2026-11-10', stripe_invoice_id: 'in_FAKEnov' }), linha({ dia: '2026-12-10', stripe_invoice_id: 'in_FAKEdez' })];
    const s2 = situacaoDoBoleto(estado(dois, dia('2026-12-14')), { agora: dia('2026-12-14'), temAssinatura: true });
    expect(s2?.descricao).toContain('Há 2 boletos de mensalidade em aberto, e o acesso só volta quando todos forem pagos');
  });

  it('em atraso com um boleto novo valendo: aguardando, mas adicionais travados e o bloqueio à vista', () => {
    const l = [linha({ dia: '2026-12-10', boleto_vence_em: new Date('2026-12-16T23:59:00-03:00').toISOString(), geracoes: 2 })];
    const s = situacaoDoBoleto(estado(l, dia('2026-12-12')), { agora: dia('2026-12-12'), temAssinatura: true });
    expect(s).toMatchObject({ chave: 'aguardando', tom: 'warning', adicionaisTravados: true });
    expect(s?.descricao).toBe('A mensalidade venceu em 10/12/2026. Pague este boleto até 16/12/2026.');
    expect(s?.bloqueio?.dias).toBe(2);
  });

  it('mensalidade cujo boleto o Stripe recusou: "Boleto não gerado", com o que conferir e os dias para o bloqueio', () => {
    const l = [linha({ dia: '2026-12-10', boleto_vence_em: null, boleto_numero: null, boleto_url: null, boleto_pdf: null, geracoes: 0 })];
    const s = situacaoDoBoleto(estado(l, dia('2026-12-06')), { agora: dia('2026-12-06'), temAssinatura: true });
    expect(s).toMatchObject({ chave: 'sem_boleto', titulo: 'Boleto não gerado', adicionaisTravados: false });
    expect(s?.descricao).toContain('Confira os dados, salve e clique em "Gerar novo boleto"');
    expect(s?.bloqueio?.data).toBe('14/12/2026');
  });

  it('primeiro boleto: aguardando, depois vencido (sem "gerar novo"), depois anulado', () => {
    const l = [linha({ dia: '2026-12-15', primeira: true })];
    expect(situacaoDoBoleto(estado(l, dia('2026-12-10'), null))).toMatchObject({ chave: 'aguardando', bloqueio: null });
    const vencido = situacaoDoBoleto(estado(l, dia('2026-12-16'), null));
    expect(vencido).toMatchObject({ chave: 'primeiro_vencido', titulo: 'Boleto vencido' });
    const anulado = [linha({ dia: '2026-12-15', primeira: true, situacao: 'anulado' })];
    expect(situacaoDoBoleto(estado(anulado, dia('2026-12-17'), null))).toMatchObject({ chave: 'primeiro_anulado' });
    // Assinou com cartão depois: o boleto velho some.
    expect(situacaoDoBoleto(estado(anulado, dia('2026-12-17'), 'sub_FAKEcartao'), { temAssinatura: true })).toBeNull();
  });

  it('diasAteOBloqueio conta dias de Brasília, não horas', () => {
    const bloqueia = datasDoVencimento(dia('2026-12-10')).bloqueiaEm.toISOString();
    expect(diasAteOBloqueio(bloqueia, new Date('2026-12-10T00:30:00-03:00'))).toBe(4);
    expect(diasAteOBloqueio(bloqueia, new Date('2026-12-13T23:30:00-03:00'))).toBe(1);
  });

  it('lerEstado recusa resposta sem a liberação (backend antigo ou erro)', () => {
    expect(lerEstado({})).toBeNull();
    expect(lerEstado(null)).toBeNull();
    expect(lerEstado({ liberado: false })).toMatchObject({ liberado: false, boleto: null, forma: null });
  });

  it('a linha do boleto sem teste grátis é a do pedido', () => {
    expect(TEXTO_SEM_TESTE).toBe('No boleto não há teste grátis. O acesso libera assim que o pagamento for confirmado, em até 1 dia útil.');
  });
});

describe('resumo do Faturamento', () => {
  const agora = dia('2026-12-12');
  const p = (x: Partial<LinhaDoPainel>): LinhaDoPainel => ({
    conta_id: CONTA, conta: 'Conta Exemplo', subscription_status: 'active', assinatura_atual: true,
    stripe_invoice_id: 'in_FAKE1', primeira: false, situacao: 'aberto', valor_centavos: 49990,
    vence_em: dia('2026-12-15').toISOString(), bloqueia_em: dia('2026-12-19').toISOString(),
    boleto_url: null, boleto_pdf: null, boleto_vence_em: dia('2026-12-15').toISOString(), fatura_url: null,
    pago_em: null, geracoes: 1, em_atraso: false, bloqueado: false, created_at: agora.toISOString(), ...x,
  });

  it('conta Contas, abertos, vencidos e bloqueadas', () => {
    const linhas = [
      p({ stripe_invoice_id: 'in_FAKEa' }),
      p({ stripe_invoice_id: 'in_FAKEb', conta_id: 'aaaaaaaa-0000-4000-8000-000000000002', em_atraso: true, boleto_vence_em: dia('2026-12-10').toISOString() }),
      p({ stripe_invoice_id: 'in_FAKEc', conta_id: 'aaaaaaaa-0000-4000-8000-000000000003', em_atraso: true, bloqueado: true }),
      p({ stripe_invoice_id: 'in_FAKEd', conta_id: 'aaaaaaaa-0000-4000-8000-000000000004', primeira: true, bloqueia_em: null, boleto_vence_em: dia('2026-12-11').toISOString(), assinatura_atual: false }),
      p({ stripe_invoice_id: 'in_FAKEe', conta_id: 'aaaaaaaa-0000-4000-8000-000000000005', situacao: 'pago', assinatura_atual: true }),
      p({ stripe_invoice_id: 'in_FAKEf', conta_id: 'aaaaaaaa-0000-4000-8000-000000000006', situacao: 'anulado', primeira: true, assinatura_atual: false }),
    ];
    const r = resumoDosBoletos(linhas, agora);
    expect(r.contasNoBoleto).toBe(5);
    expect(r.abertos.map((l) => l.stripe_invoice_id)).toEqual(['in_FAKEa']);
    expect(r.vencidos.map((l) => l.stripe_invoice_id)).toEqual(['in_FAKEb', 'in_FAKEc', 'in_FAKEd']);
    expect(r.contasBloqueadas).toBe(1);
    expect(r.historico).toHaveLength(2);
    expect(linhas.map((l) => rotuloDoBoleto(l, agora).texto)).toEqual([
      'Aguardando pagamento', 'Vencido', 'Conta bloqueada', 'Vencido', 'Pago', 'Anulado',
    ]);
    expect(rotuloDoBoleto(p({ boleto_vence_em: null, geracoes: 0 }), agora).texto).toBe('Boleto não gerado');
  });
});

describe('ajuda do boleto', () => {
  it('existe, é do Gerente e aparece na página de Ajuda (ligado em 2026-12-17)', () => {
    const e = FEATURE_HELP['page:boleto'];
    expect(e).toMatchObject({ minRole: 'gerente', capacidade: 'billing.manage', oculta: !BOLETO_NA_AJUDA });
    expect(BOLETO_NA_AJUDA).toBe(true);
    expect(getHelpEntries().some((e) => e.key === 'page:boleto')).toBe(true);
  });

  it('a ajuda da assinatura e a da tela de bloqueio contam que dá para pagar por boleto', () => {
    for (const chave of ['page:settings-subscription', 'page:paywall']) {
      const texto = JSON.stringify(FEATURE_HELP[chave]);
      expect(texto, chave).toContain('Como você quer pagar?');
      expect(texto, chave).toMatch(/não há teste grátis/);
    }
  });
});

it('boletoParaTela segue sem id do Stripe', () => {
  const t = boletoParaTela(linha({ dia: '2026-12-10' }), dia('2026-12-10'));
  expect(Object.keys(t)).not.toContain('stripe_invoice_id');
});
