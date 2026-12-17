// =============================================================================
// boleto-recusa — por que o Stripe recusou o boleto, e o que dizer (sessão 4)
// =============================================================================
// A recusa é a resposta do pedido que gera o boleto: não vira evento e não fica
// no pagamento. Quem não guardar o erro na hora perde o motivo. Aqui ele vira:
//
//   1. o DETALHE para o superadmin (public.boleto_recusas, migração
//      20261216000001): tipo, código, campo, número do pedido e o texto do
//      Stripe sem dado pessoal (ele repete o email na mensagem, por exemplo);
//   2. a CLASSE, que decide o que o cliente lê:
//        pagador       um dado do pagador não foi aceito: a frase diz qual;
//        nosso         conta do Stripe, configuração, rede: não é o cliente;
//        desconhecida  não sabemos: frase neutra, sem culpar ninguém.
//
// Os formatos de erro foram medidos no Stripe de teste em 2026-12-16
// (docs/BOLETO_ENSAIO.md, "Recusas"). Regra do Stripe descoberta em produção no
// mesmo dia: tax_id_invalid também sai quando o documento do pagador é o da
// própria empresa que recebe ("cannot match your legal entity tax id").
//
// Sem Deno e sem import do boleto.ts: o Vitest testa (boletoRecusa.test.ts).
// =============================================================================

import type { BillingDetailsRow } from './billing-details.ts';

export type MomentoDaRecusa = 'assinar' | 'renovacao' | 'gerar_novo';
export type ClasseDaRecusa = 'pagador' | 'nosso' | 'desconhecida';
export type CampoDoPagador = 'documento' | 'cep' | 'estado' | 'cidade' | 'endereco' | 'nome' | 'email';

export interface MotivoDaRecusa {
  classe: ClasseDaRecusa;
  /** Só em classe 'pagador': o campo dos dados para a nota fiscal. */
  campo: CampoDoPagador | null;
}

/** Os argumentos de public.boleto_recusa_registrar. */
export interface LinhaDaRecusa {
  p_conta: string;
  p_momento: MomentoDaRecusa;
  p_classe: ClasseDaRecusa;
  p_campo: CampoDoPagador | null;
  p_tipo: string | null;
  p_codigo: string | null;
  p_codigo_recusa: string | null;
  p_parametro: string | null;
  p_mensagem: string | null;
  p_pedido: string | null;
  p_status: number | null;
  p_fatura: string | null;
}

interface ErroDoStripe {
  type?: unknown;
  code?: unknown;
  decline_code?: unknown;
  param?: unknown;
  requestId?: unknown;
  statusCode?: unknown;
  message?: unknown;
}

const texto = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Código do Stripe que já diz o campo. */
const CAMPO_DO_CODIGO: Record<string, CampoDoPagador> = {
  tax_id_invalid: 'documento',
  postal_code_invalid: 'cep',
  email_invalid: 'email',
};

/** Código que nunca é dado do cliente. */
const CODIGOS_NOSSOS = new Set([
  'country_code_invalid', // o país quem manda somos nós (sempre BR)
  'payment_method_unactivated',
  'payment_intent_invalid_parameter',
  'resource_missing',
  'amount_too_small',
  'amount_too_large',
  'livemode_mismatch',
  'api_key_expired',
  'idempotency_key_in_use',
  'lock_timeout',
  'rate_limit',
]);

/** O campo dos dados da nota que um nome de parâmetro do Stripe aponta. */
function campoDoParametro(param: string): CampoDoPagador | null {
  if (/tax_id|\[boleto\]$/.test(param)) return 'documento';
  if (/postal_code/.test(param)) return 'cep';
  if (/\[state\]/.test(param)) return 'estado';
  if (/\[city\]/.test(param)) return 'cidade';
  if (/\[line[12]\]|\[address\]$/.test(param)) return 'endereco';
  if (/(^|\[)name(\]|$)/.test(param)) return 'nome';
  if (/(^|\[)email(\]|$)/.test(param)) return 'email';
  return null;
}

/** O que a recusa quer dizer. Na dúvida, 'desconhecida': nunca culpa o cliente. */
export function classificarRecusa(err: unknown): MotivoDaRecusa {
  const e = (err ?? {}) as ErroDoStripe;
  const tipo = texto(e.type);
  const codigo = texto(e.code);
  const param = texto(e.param);
  const msg = texto(e.message);
  const nosso: MotivoDaRecusa = { classe: 'nosso', campo: null };

  // Só pedido inválido e recusa de pagamento podem falar do cliente. Rede,
  // chave, permissão, limite, chave de idempotência e erro interno, não.
  if (tipo.startsWith('Stripe') && tipo !== 'StripeInvalidRequestError' && tipo !== 'StripeCardError') return nosso;
  if (CODIGOS_NOSSOS.has(codigo) || /payment_method_types/.test(param)) return nosso;
  // "The payment method type "boleto" is invalid. Please ensure the provided
  // type is activated in your dashboard": a conta do Stripe, não o cliente.
  if (/activated in your dashboard|payment method type/i.test(msg)) return nosso;

  const campo = CAMPO_DO_CODIGO[codigo]
    ?? campoDoParametro(param)
    // "Invalid BR state code.": vem sem código e sem parâmetro.
    ?? (/\bstate code\b/i.test(msg) ? 'estado' : null)
    ?? (/\btax id\b|\btax_id\b/i.test(msg) ? 'documento' : null);
  if (campo) return { classe: 'pagador', campo };
  return { classe: 'desconhecida', campo: null };
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * O texto do Stripe sem dado pessoal: sai o que a Conta digitou (nome, email,
 * endereço, documento), todo email, toda sequência com cara de documento ou CEP
 * e todo id do Stripe. O que sobra é a frase fixa dele.
 */
export function limparMensagem(mensagem: unknown, pagador: BillingDetailsRow | null): string | null {
  let m = texto(mensagem).trim();
  if (!m) return null;
  const digitado = [pagador?.legal_name, pagador?.invoice_email, pagador?.street, pagador?.complement, pagador?.district, pagador?.city, pagador?.tax_id, pagador?.cep]
    .map((v) => v?.trim() ?? '')
    .filter((v) => v.length >= 3)
    .sort((a, b) => b.length - a.length);
  for (const v of digitado) m = m.replace(new RegExp(escapar(v), 'gi'), '[dado]');
  return m
    .replace(/[^\s<>"'`]+@[^\s<>"'`]+/g, '[dado]')
    .replace(/\b(?:cus|sub|pi|in|pm|acct|price|prod|req|seti|ch|promo|si)_[A-Za-z0-9]+/g, '[id]')
    // Email inválido vem inteiro depois dos dois pontos, às vezes sem arroba.
    .replace(/(invalid email address:\s*)\S.*$/i, '$1[dado]')
    .replace(/\d[\d.\-/ ]{2,}\d/g, '[dado]')
    .slice(0, 400);
}

/** A linha para public.boleto_recusa_registrar. */
export function linhaDaRecusa(
  err: unknown,
  onde: { contaId: string; momento: MomentoDaRecusa; faturaId: string | null; pagador: BillingDetailsRow | null },
): LinhaDaRecusa {
  const e = (err ?? {}) as ErroDoStripe;
  const { classe, campo } = classificarRecusa(err);
  const ou = (v: unknown) => texto(v) || null;
  return {
    p_conta: onde.contaId,
    p_momento: onde.momento,
    p_classe: classe,
    p_campo: campo,
    p_tipo: ou(e.type),
    p_codigo: ou(e.code),
    p_codigo_recusa: ou(e.decline_code),
    p_parametro: ou(e.param),
    p_mensagem: limparMensagem(e.message, onde.pagador),
    p_pedido: ou(e.requestId),
    p_status: typeof e.statusCode === 'number' ? e.statusCode : null,
    p_fatura: onde.faturaId,
  };
}

// --------------------------------------------------------- o que o cliente lê

const CONFIRA: Record<CampoDoPagador, { recusado: string; confira: string }> = {
  documento: { recusado: 'o CPF ou CNPJ não foi aceito', confira: 'o CPF ou CNPJ' },
  cep: { recusado: 'o CEP não foi aceito', confira: 'o CEP' },
  estado: { recusado: 'o estado (UF) não foi aceito', confira: 'o estado (UF)' },
  cidade: { recusado: 'a cidade não foi aceita', confira: 'a cidade' },
  endereco: { recusado: 'o endereço não foi aceito', confira: 'a rua e o número' },
  nome: { recusado: 'o nome não foi aceito', confira: 'o nome completo ou a razão social' },
  email: { recusado: 'o email não foi aceito', confira: 'o email' },
};

/** Problema nosso ou do Stripe, ao assinar (frase pedida pelo dono). */
export const MSG_NOSSO_ASSINAR =
  'O boleto não foi gerado e nada foi cobrado. Não é problema nos seus dados. Assine com cartão ou tente mais tarde.';
/** Idem, com a assinatura por boleto já feita: não há "assinar com cartão" aqui. */
export const MSG_NOSSO_NOVO = 'O boleto não foi gerado. Não é problema nos seus dados. Tente mais tarde.';
export const MSG_DESCONHECIDA_ASSINAR =
  'O boleto não foi gerado e nada foi cobrado. Ainda não sabemos o motivo, e nossa equipe já foi avisada. Tente mais tarde ou assine com cartão.';
export const MSG_DESCONHECIDA_NOVO =
  'O boleto não foi gerado. Ainda não sabemos o motivo, e nossa equipe já foi avisada. Tente mais tarde.';

/** A frase, o HTTP e o código da resposta para a tela. */
export function respostaDaRecusa(
  motivo: MotivoDaRecusa,
  momento: MomentoDaRecusa,
): { mensagem: string; status: number; code: string } {
  const assinar = momento === 'assinar';
  if (motivo.classe === 'pagador' && motivo.campo) {
    const c = CONFIRA[motivo.campo];
    return {
      mensagem: `O boleto não foi gerado: ${c.recusado}. Confira ${c.confira} nos dados para a nota fiscal, salve e tente de novo.${assinar ? ' Nada foi cobrado.' : ''}`,
      status: 422,
      code: 'pagador_recusado',
    };
  }
  if (motivo.classe === 'nosso') {
    return { mensagem: assinar ? MSG_NOSSO_ASSINAR : MSG_NOSSO_NOVO, status: 503, code: 'boleto_fora_do_stripe' };
  }
  return { mensagem: assinar ? MSG_DESCONHECIDA_ASSINAR : MSG_DESCONHECIDA_NOVO, status: 502, code: 'boleto_recusado' };
}
