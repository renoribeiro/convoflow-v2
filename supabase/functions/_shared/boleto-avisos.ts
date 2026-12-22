// =============================================================================
// boleto-avisos (núcleo) — os emails do boleto, com a marca ConvoFlow
// =============================================================================
// Migração 20261211000001. O que mandar e para quem vem do banco
// (public.boleto_avisos_pendentes): boleto emitido (cada boleto novo), lembrete
// 2 dias antes, lembrete no dia do vencimento, o aviso de que o boleto da
// mensalidade não foi gerado (20261222000002, com o sino do Gerente) e o aviso
// de que a Conta foi bloqueada. A edge function boleto-avisos é só a casca; o cron a chama a cada
// 5 minutos, só quando há o que mandar.
//
// Nunca dois emails iguais: a marca no banco depois do envio e a chave de
// idempotência do Resend (o mesmo pedido em 24 h devolve o primeiro email).
// No log entram a fatura e o tipo; nunca um endereço nem o número do boleto.
//
// Sem Deno aqui: src/lib/billing/boletoAvisos.test.ts testa.
// =============================================================================

import { EMAIL } from './report-core.ts';
import { datasDoVencimento } from './boleto.ts';

export const SITE = 'https://www.convoflow.com.br';
export const RESPONDER_PARA = 'contato@convoflow.com.br';
/** O Resend aceita 2 pedidos por segundo. */
export const PAUSA_ENTRE_ENVIOS_MS = 600;
/** PDF maior que isto vai só como link. */
export const PDF_MAXIMO_BYTES = 2_000_000;

/**
 * 'nao_gerado' (20261222000002, achado C05): a mensalidade saiu e o boleto não
 * (o Stripe recusou um dado do pagador, ou a Conta não tem dados para a nota).
 * Antes dele, o primeiro email nesse caso era o de Conta bloqueada.
 */
export type TipoDeAviso = 'emitido' | 'lembrete_2_dias' | 'lembrete_no_dia' | 'nao_gerado' | 'bloqueio';

/** Onde o Gerente gera o boleto de novo. */
export const CAMINHO_DA_ASSINATURA = '/dashboard/settings?tab=subscription';

export interface AvisoPendente {
  stripe_invoice_id: string;
  tenant_id: string;
  tipo: TipoDeAviso;
  geracao: number;
  primeira: boolean;
  valor_centavos: number;
  vence_em: string;
  bloqueia_em: string;
  boleto_numero: string | null;
  boleto_url: string | null;
  boleto_pdf: string | null;
  boleto_vence_em: string | null;
  emails: string[];
}

export interface EmailDoBoleto {
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo: string;
  idempotencyKey: string;
  attachments?: Array<{ filename: string; content: string }>;
}

export function reais(centavos: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(centavos / 100).replace(/[\u00a0\u202f]/g, ' ');
}

export function dataCurta(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso));
}

/** O link do PDF só é baixado se for do Stripe. */
export function pdfDoStripe(url: string | null): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'stripe.com' || u.hostname.endsWith('.stripe.com'));
  } catch {
    return false;
  }
}

/** Assunto, parágrafos e botões de cada tipo. Texto simples, sem hífen nem travessão. */
export function conteudoDoAviso(a: AvisoPendente): { subject: string; paragrafos: string[]; mostrarBoleto: boolean } {
  const valor = reais(a.valor_centavos);
  const venceBoleto = a.boleto_vence_em ? dataCurta(a.boleto_vence_em) : dataCurta(a.vence_em);
  // O último dia de tolerância é a véspera do bloqueio.
  const ultimoDia = (() => {
    const d = new Date(Date.parse(a.bloqueia_em) - 12 * 3600 * 1000);
    return dataCurta(d.toISOString());
  })();
  const confirmacao = 'Depois de pagar, a confirmação pode levar até 1 dia útil.';
  const tolerancia = a.primeira
    ? 'O acesso ao ConvoFlow é liberado assim que o pagamento for confirmado.'
    : `Se o boleto não for pago, a Conta continua funcionando até ${ultimoDia} e é bloqueada no dia seguinte.`;

  switch (a.tipo) {
    case 'emitido':
      return {
        subject: `Seu boleto do ConvoFlow: ${valor}, vence em ${venceBoleto}`,
        paragrafos: [
          a.primeira ? 'Olá! Aqui está o boleto da sua assinatura do ConvoFlow.' : 'Olá! Aqui está o boleto da mensalidade do ConvoFlow.',
          `Valor: ${valor}. Vencimento: ${venceBoleto}.`,
          tolerancia,
          confirmacao,
        ],
        mostrarBoleto: true,
      };
    case 'lembrete_2_dias':
      return {
        subject: `Lembrete: seu boleto do ConvoFlow vence em ${venceBoleto}`,
        paragrafos: [
          `Olá! Seu boleto de ${valor} vence daqui a 2 dias, em ${venceBoleto}.`,
          tolerancia,
          `Se você já pagou, pode ignorar este email. ${confirmacao}`,
        ],
        mostrarBoleto: true,
      };
    case 'lembrete_no_dia':
      return {
        subject: 'Seu boleto do ConvoFlow vence hoje',
        paragrafos: [
          `Olá! Seu boleto de ${valor} vence hoje, ${venceBoleto}.`,
          tolerancia,
          `Se você já pagou, pode ignorar este email. ${confirmacao}`,
        ],
        mostrarBoleto: true,
      };
    case 'nao_gerado':
      return {
        subject: 'O boleto da sua mensalidade do ConvoFlow não foi gerado',
        paragrafos: [
          `Olá! A mensalidade do ConvoFlow de ${valor}, com vencimento em ${dataCurta(a.vence_em)}, foi lançada, mas o boleto dela não foi gerado.`,
          'Isso acontece quando um dado para a nota fiscal, que também é o dado do pagador do boleto, não foi aceito pelo Stripe, que emite o boleto, ou ainda não foi preenchido. Entre no ConvoFlow, abra Configurações › Assinatura, confira os dados para a nota fiscal, salve e clique em "Gerar novo boleto". Se algum campo não for aceito, a tela diz qual.',
          tolerancia,
        ],
        mostrarBoleto: false,
      };
    case 'bloqueio':
      return {
        subject: 'Sua Conta no ConvoFlow foi bloqueada por falta de pagamento',
        paragrafos: [
          `Olá! A sua Conta no ConvoFlow foi bloqueada porque o boleto de ${valor}, com vencimento em ${dataCurta(a.vence_em)}, não foi pago.`,
          'Seus dados continuam guardados. Para liberar, entre no ConvoFlow, gere um novo boleto na tela de pagamento e pague.',
          `O acesso volta sozinho assim que o pagamento for confirmado. ${confirmacao}`,
        ],
        mostrarBoleto: false,
      };
  }
}

/** O botão para o site: entrar (Conta bloqueada) ou a aba onde se gera o boleto. */
function linkDoSiteNoEmail(tipo: TipoDeAviso): { url: string; nome: string } | null {
  if (tipo === 'bloqueio') return { url: `${SITE}/dashboard`, nome: 'Entrar no ConvoFlow' };
  if (tipo === 'nao_gerado') return { url: `${SITE}${CAMINHO_DA_ASSINATURA}`, nome: 'Abrir Assinatura' };
  return null;
}

function escapar(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** O email inteiro, no visual dos emails do ConvoFlow. */
export function montarEmailDoBoleto(a: AvisoPendente): { subject: string; html: string; text: string } {
  const { subject, paragrafos, mostrarBoleto } = conteudoDoAviso(a);
  const p = (t: string) => `<p style="font-size:15px;line-height:1.6;color:${EMAIL.ink};margin:0 0 16px;">${escapar(t)}</p>`;
  const botao = (url: string, nome: string) =>
    `<a href="${escapar(url)}" style="display:inline-block;background:${EMAIL.lime};color:${EMAIL.ink};font-weight:700;text-decoration:none;border-radius:8px;padding:12px 20px;margin:0 8px 8px 0;">${escapar(nome)}</a>`;

  const blocoDoBoleto = mostrarBoleto && (a.boleto_url || a.boleto_numero)
    ? `<div style="background:${EMAIL.bg};border:1px solid ${EMAIL.border};border-radius:10px;padding:16px;margin:0 0 16px;">
        ${a.boleto_numero ? `<div style="font-size:12px;color:${EMAIL.muted};margin:0 0 4px;">Número do boleto (linha digitável)</div>
        <div style="font-size:15px;font-weight:700;color:${EMAIL.ink};word-break:break-all;margin:0 0 12px;">${escapar(a.boleto_numero)}</div>` : ''}
        ${a.boleto_url ? botao(a.boleto_url, 'Abrir o boleto') : ''}
        ${a.boleto_pdf ? botao(a.boleto_pdf, 'Baixar o PDF') : ''}
      </div>`
    : '';
  const linkDoSite = linkDoSiteNoEmail(a.tipo);
  const botaoSite = linkDoSite ? `<div style="margin:0 0 16px;">${botao(linkDoSite.url, linkDoSite.nome)}</div>` : '';

  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:${EMAIL.bg};font-family:${EMAIL.font.replace(/"/g, "'")};">
  <div style="max-width:600px;margin:0 auto;padding:24px;">
    <div style="background:${EMAIL.ink};border-radius:12px 12px 0 0;padding:20px 24px;color:${EMAIL.bg};font-size:20px;font-weight:700;">ConvoFlow</div>
    <div style="background:${EMAIL.card};border:1px solid ${EMAIL.border};border-top:none;border-radius:0 0 12px 12px;padding:24px 24px 8px;">
      ${paragrafos.slice(0, 2).map(p).join('\n      ')}
      ${blocoDoBoleto}${botaoSite}
      ${paragrafos.slice(2).map(p).join('\n      ')}
      ${p(`Dúvidas? É só responder este email ou escrever para ${RESPONDER_PARA}.`)}
    </div>
  </div>
</body></html>`;

  const linhasDoBoleto = mostrarBoleto
    ? [
      a.boleto_numero ? `Número do boleto: ${a.boleto_numero}` : '',
      a.boleto_url ? `Abrir o boleto: ${a.boleto_url}` : '',
      a.boleto_pdf ? `Baixar o PDF: ${a.boleto_pdf}` : '',
    ].filter(Boolean)
    : [];
  const text = [
    ...paragrafos.slice(0, 2),
    ...(linhasDoBoleto.length ? [linhasDoBoleto.join('\n')] : []),
    ...(linkDoSite ? [`${linkDoSite.nome}: ${linkDoSite.url}`] : []),
    ...paragrafos.slice(2),
    `Dúvidas? É só responder este email ou escrever para ${RESPONDER_PARA}.`,
  ].join('\n\n');

  return { subject, html, text };
}

export interface DepsDosAvisos {
  pendentes(): Promise<AvisoPendente[]>;
  marcar(invoiceId: string, tipo: TipoDeAviso, geracao: number): Promise<void>;
  /** O PDF em base64, ou null (falhou, grande demais). */
  baixarPdf(url: string): Promise<string | null>;
  enviar(email: EmailDoBoleto): Promise<void>;
  registrar(invoiceId: string, tipo: TipoDeAviso, situacao: 'enviado' | 'falhou' | 'sem_destinatario'): void;
  esperar(ms: number): Promise<void>;
}

export interface ResultadoDosAvisos {
  enviados: number;
  falhas: number;
  semDestinatario: number;
}

/** Uma rodada: manda o que está pendente agora. Email que falha volta na próxima. */
export async function rodarAvisosDeBoleto(deps: DepsDosAvisos): Promise<ResultadoDosAvisos> {
  const lista = await deps.pendentes();
  const r: ResultadoDosAvisos = { enviados: 0, falhas: 0, semDestinatario: 0 };
  let primeiro = true;
  for (const a of lista) {
    if (!a.emails?.length) {
      // Sem ninguém para receber: marca para não voltar a cada 5 minutos.
      await deps.marcar(a.stripe_invoice_id, a.tipo, a.geracao);
      deps.registrar(a.stripe_invoice_id, a.tipo, 'sem_destinatario');
      r.semDestinatario++;
      continue;
    }
    if (!primeiro) await deps.esperar(PAUSA_ENTRE_ENVIOS_MS);
    primeiro = false;

    const corpo = montarEmailDoBoleto(a);
    const conteudo = conteudoDoAviso(a);
    let anexos: EmailDoBoleto['attachments'];
    if (conteudo.mostrarBoleto && a.tipo === 'emitido' && pdfDoStripe(a.boleto_pdf)) {
      const pdf = await deps.baixarPdf(a.boleto_pdf as string).catch(() => null);
      if (pdf) anexos = [{ filename: 'Boleto ConvoFlow.pdf', content: pdf }];
    }
    try {
      await deps.enviar({
        ...corpo,
        to: a.emails,
        replyTo: RESPONDER_PARA,
        idempotencyKey: `boleto/${a.stripe_invoice_id}/${a.tipo}/${a.geracao}`,
        ...(anexos ? { attachments: anexos } : {}),
      });
    } catch {
      // O motivo do Resend pode citar o endereço: não vai para o log.
      deps.registrar(a.stripe_invoice_id, a.tipo, 'falhou');
      r.falhas++;
      continue;
    }
    await deps.marcar(a.stripe_invoice_id, a.tipo, a.geracao);
    deps.registrar(a.stripe_invoice_id, a.tipo, 'enviado');
    r.enviados++;
  }
  return r;
}

/** Para os testes e o texto: a véspera do bloqueio a partir do vencimento. */
export function ultimoDiaDeTolerancia(venceEm: string): string {
  const { bloqueiaEm } = datasDoVencimento(new Date(venceEm));
  return dataCurta(new Date(bloqueiaEm.getTime() - 12 * 3600 * 1000).toISOString());
}
