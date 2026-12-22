/**
 * Boleto, sessão 2: os emails do boleto (_shared/boleto-avisos.ts).
 * Endereços em example.com, ids do Stripe com FAKE.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  PAUSA_ENTRE_ENVIOS_MS,
  RESPONDER_PARA,
  SITE,
  conteudoDoAviso,
  montarEmailDoBoleto,
  pdfDoStripe,
  rodarAvisosDeBoleto,
  ultimoDiaDeTolerancia,
  type AvisoPendente,
  type DepsDosAvisos,
  type EmailDoBoleto,
  type TipoDeAviso,
} from '../../../supabase/functions/_shared/boleto-avisos';

const TIPOS: TipoDeAviso[] = ['emitido', 'lembrete_2_dias', 'lembrete_no_dia', 'nao_gerado', 'bloqueio'];

function aviso(over: Partial<AvisoPendente> = {}): AvisoPendente {
  return {
    stripe_invoice_id: 'in_FAKE1',
    tenant_id: 'aaaaaaaa-0000-4000-8000-000000000001',
    tipo: 'emitido',
    geracao: 1,
    primeira: false,
    valor_centavos: 49990,
    // Vence 18/12 (meio dia de Brasília); tolerância 19, 20 e 21; bloqueia 22/12.
    vence_em: '2026-12-18T15:00:00Z',
    bloqueia_em: '2026-12-22T03:00:00Z',
    boleto_numero: '23790.00000 00000.000000 00000.000000 1 00000000049990',
    boleto_url: 'https://payments.stripe.com/boleto/voucher/FAKE',
    boleto_pdf: 'https://payments.stripe.com/boleto/voucher/FAKE/pdf',
    boleto_vence_em: '2026-12-19T02:59:59Z',
    emails: ['gerente@example.com', 'financeiro@example.com'],
    ...over,
  };
}

function deps(over: Partial<DepsDosAvisos> = {}, lista: AvisoPendente[] = [aviso()]) {
  const enviados: EmailDoBoleto[] = [];
  const marcados: string[] = [];
  const registros: string[] = [];
  const d: DepsDosAvisos = {
    pendentes: vi.fn(async () => lista),
    marcar: vi.fn(async (inv, tipo, ger) => { marcados.push(`${inv}/${tipo}/${ger}`); }),
    baixarPdf: vi.fn(async () => 'UERGRkFLRQ=='),
    enviar: vi.fn(async (e: EmailDoBoleto) => { enviados.push(e); }),
    registrar: vi.fn((inv, tipo, sit) => { registros.push(`${inv}/${tipo}/${sit}`); }),
    esperar: vi.fn(async () => undefined),
    ...over,
  };
  return { d, enviados, marcados, registros };
}

describe('texto dos emails', () => {
  it.each(TIPOS.flatMap((t) => [[t, false], [t, true]] as const))('%s (primeira=%s): sem hífen nem travessão', (tipo, primeira) => {
    const { subject, text } = montarEmailDoBoleto(aviso({ tipo, primeira }));
    // A linha digitável e os links têm pontos e barras, não hífen; mesmo assim só o texto escrito por nós conta.
    const nosso = conteudoDoAviso(aviso({ tipo, primeira }));
    for (const t of [subject, ...nosso.paragrafos]) {
      expect(t).not.toMatch(/[-‐-―]/);
    }
    expect(text).toContain(RESPONDER_PARA);
  });

  it('emitido: valor, vencimento do boleto, link, PDF e número', () => {
    const { subject, html, text } = montarEmailDoBoleto(aviso());
    expect(subject).toContain('R$');
    expect(subject).toContain('499,90');
    expect(subject).toContain('18/12/2026');
    for (const s of [html, text]) {
      expect(s).toContain('https://payments.stripe.com/boleto/voucher/FAKE');
      expect(s).toContain('https://payments.stripe.com/boleto/voucher/FAKE/pdf');
      expect(s).toContain('23790.00000');
    }
    expect(html).toContain('Abrir o boleto');
    expect(html).toContain('Baixar o PDF');
  });

  it('renovação: diz até quando a Conta funciona (véspera do bloqueio)', () => {
    const { text } = montarEmailDoBoleto(aviso());
    expect(ultimoDiaDeTolerancia('2026-12-18T15:00:00Z')).toBe('21/12/2026');
    expect(text).toContain('continua funcionando até 21/12/2026');
  });

  it('primeiro boleto: fala em liberar o acesso, não em bloqueio', () => {
    const { text } = montarEmailDoBoleto(aviso({ primeira: true }));
    expect(text).toContain('liberado assim que o pagamento for confirmado');
    expect(text).not.toContain('bloqueada');
  });

  it('lembretes: 2 dias antes e no dia', () => {
    expect(montarEmailDoBoleto(aviso({ tipo: 'lembrete_2_dias' })).text).toContain('daqui a 2 dias');
    expect(montarEmailDoBoleto(aviso({ tipo: 'lembrete_no_dia' })).subject).toContain('vence hoje');
  });

  it('bloqueio: sem o boleto velho, com o caminho para gerar outro e o link do site', () => {
    const { subject, html, text } = montarEmailDoBoleto(aviso({ tipo: 'bloqueio' }));
    expect(subject).toContain('bloqueada');
    expect(text).toContain('gere um novo boleto');
    expect(text).toContain(`${SITE}/dashboard`);
    expect(html).toContain('Entrar no ConvoFlow');
    expect(html).not.toContain('Abrir o boleto');
    expect(text).not.toContain('payments.stripe.com');
  });

  it('não gerado (achado C05): o que aconteceu, o caminho na tela, a data do bloqueio e o link da Assinatura', () => {
    const semBoleto = aviso({
      tipo: 'nao_gerado',
      geracao: 0,
      boleto_numero: null,
      boleto_url: null,
      boleto_pdf: null,
      boleto_vence_em: null,
    });
    const { subject, html, text } = montarEmailDoBoleto(semBoleto);
    expect(subject).toBe('O boleto da sua mensalidade do ConvoFlow não foi gerado');
    expect(text).toContain('com vencimento em 18/12/2026, foi lançada, mas o boleto dela não foi gerado');
    expect(text).toContain('Configurações › Assinatura');
    expect(text).toContain('"Gerar novo boleto"');
    expect(text).toContain('continua funcionando até 21/12/2026');
    expect(text).toContain(`${SITE}/dashboard/settings?tab=subscription`);
    expect(html).toContain('Abrir Assinatura');
    expect(html).not.toContain('Abrir o boleto');
    expect(text).not.toContain('payments.stripe.com');
  });

  it('escapa o que vem de fora no HTML', () => {
    const { html } = montarEmailDoBoleto(aviso({ boleto_numero: '<script>x</script>' }));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('PDF só se for https do Stripe', () => {
    expect(pdfDoStripe('https://payments.stripe.com/x/pdf')).toBe(true);
    expect(pdfDoStripe('https://stripe.com/x')).toBe(true);
    expect(pdfDoStripe('http://payments.stripe.com/x')).toBe(false);
    expect(pdfDoStripe('https://stripe.com.example.com/x')).toBe(false);
    expect(pdfDoStripe('https://evilstripe.com/x')).toBe(false);
    expect(pdfDoStripe('não é url')).toBe(false);
    expect(pdfDoStripe(null)).toBe(false);
  });
});

describe('a rodada de envios', () => {
  it('emitido: manda para todos, com o PDF anexo, chave de idempotência e marca depois', async () => {
    const { d, enviados, marcados, registros } = deps();
    const r = await rodarAvisosDeBoleto(d);
    expect(r).toEqual({ enviados: 1, falhas: 0, semDestinatario: 0 });
    expect(enviados[0]!.to).toEqual(['gerente@example.com', 'financeiro@example.com']);
    expect(enviados[0]!.replyTo).toBe(RESPONDER_PARA);
    expect(enviados[0]!.idempotencyKey).toBe('boleto/in_FAKE1/emitido/1');
    expect(enviados[0]!.attachments).toEqual([{ filename: 'Boleto ConvoFlow.pdf', content: 'UERGRkFLRQ==' }]);
    expect(marcados).toEqual(['in_FAKE1/emitido/1']);
    expect(registros).toEqual(['in_FAKE1/emitido/enviado']);
  });

  it('lembrete: sem anexo (o link basta); a geração entra na chave', async () => {
    const { d, enviados } = deps({}, [aviso({ tipo: 'lembrete_no_dia', geracao: 2 })]);
    await rodarAvisosDeBoleto(d);
    expect(d.baixarPdf).not.toHaveBeenCalled();
    expect(enviados[0]!.attachments).toBeUndefined();
    expect(enviados[0]!.idempotencyKey).toBe('boleto/in_FAKE1/lembrete_no_dia/2');
  });

  it('PDF que falha ou não é do Stripe: o email sai assim mesmo, só com o link', async () => {
    const a = deps({ baixarPdf: vi.fn(async () => { throw new Error('timeout'); }) });
    await rodarAvisosDeBoleto(a.d);
    expect(a.enviados[0]!.attachments).toBeUndefined();
    const b = deps({}, [aviso({ boleto_pdf: 'https://exemplo.com.br/boleto.pdf' })]);
    await rodarAvisosDeBoleto(b.d);
    expect(b.d.baixarPdf).not.toHaveBeenCalled();
    expect(b.enviados).toHaveLength(1);
  });

  it('envio que falha não marca: volta na próxima rodada; o log não leva endereço', async () => {
    const { d, marcados, registros } = deps({ enviar: vi.fn(async () => { throw new Error('recusado: gerente@example.com'); }) });
    const r = await rodarAvisosDeBoleto(d);
    expect(r).toEqual({ enviados: 0, falhas: 1, semDestinatario: 0 });
    expect(marcados).toEqual([]);
    expect(registros).toEqual(['in_FAKE1/emitido/falhou']);
    expect(registros.join(' ')).not.toContain('@');
  });

  it('sem destinatário: marca para não voltar a cada 5 minutos e não envia', async () => {
    const { d, enviados, marcados } = deps({}, [aviso({ emails: [] })]);
    const r = await rodarAvisosDeBoleto(d);
    expect(r).toEqual({ enviados: 0, falhas: 0, semDestinatario: 1 });
    expect(enviados).toEqual([]);
    expect(marcados).toEqual(['in_FAKE1/emitido/1']);
  });

  it('vários: pausa entre um envio e outro (limite do Resend), nunca antes do primeiro', async () => {
    const lista = [aviso(), aviso({ stripe_invoice_id: 'in_FAKE2', tipo: 'bloqueio' }), aviso({ stripe_invoice_id: 'in_FAKE3', tipo: 'lembrete_2_dias' })];
    const { d, enviados } = deps({}, lista);
    await rodarAvisosDeBoleto(d);
    expect(enviados).toHaveLength(3);
    expect(d.esperar).toHaveBeenCalledTimes(2);
    expect(d.esperar).toHaveBeenCalledWith(PAUSA_ENTRE_ENVIOS_MS);
  });

  it('a mesma rodada repetida (o banco ainda não marcou): a chave é a mesma, o Resend não duplica', async () => {
    const a = deps();
    await rodarAvisosDeBoleto(a.d);
    await rodarAvisosDeBoleto(a.d);
    expect(a.enviados.map((e) => e.idempotencyKey)).toEqual(['boleto/in_FAKE1/emitido/1', 'boleto/in_FAKE1/emitido/1']);
  });
});
