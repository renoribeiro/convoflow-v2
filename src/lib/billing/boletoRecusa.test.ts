/**
 * Boleto, sessão 4: o motivo da recusa do Stripe (_shared/boleto-recusa.ts).
 *
 * Os erros abaixo são os do Stripe, medidos no modo de teste em 2026-12-16
 * (docs/BOLETO_ENSAIO.md, "Recusas"). O do documento da própria empresa é o
 * texto que o Stripe de produção devolveu. Dados inventados.
 */
import { describe, expect, it } from 'vitest';
import {
  MSG_NOSSO_ASSINAR,
  MSG_NOSSO_NOVO,
  MSG_DESCONHECIDA_ASSINAR,
  MSG_DESCONHECIDA_NOVO,
  classificarRecusa,
  limparMensagem,
  linhaDaRecusa,
  respostaDaRecusa,
  type CampoDoPagador,
} from '../../../supabase/functions/_shared/boleto-recusa';
import type { BillingDetailsRow } from '../../../supabase/functions/_shared/billing-details';
import { explicacaoDaRecusa, momentoDaRecusa, rotuloDaRecusa } from './boletosAdmin';

const INVALIDO = 'StripeInvalidRequestError';
const EMPRESA = 'The boleto tax id cannot match your legal entity tax id';
const DOC = 'The provided Brazilian tax id does not appear to be valid. Please provide a valid CPF or CNPJ.';

const NOTA: BillingDetailsRow = {
  person_type: 'cnpj', tax_id: '11222333000181', legal_name: 'Fulano Comércio Ltda', cep: '60000000', street: 'Rua Exemplo',
  number: '100', complement: null, district: 'Centro', city: 'Fortaleza', state: 'CE', invoice_email: 'nota@example.com',
};

const DO_PAGADOR: Array<[string, Record<string, unknown>, CampoDoPagador, string]> = [
  ['documento inválido', { code: 'tax_id_invalid', message: DOC }, 'documento', 'Confira o CPF ou CNPJ'],
  ['documento da própria empresa', { code: 'tax_id_invalid', message: EMPRESA }, 'documento', 'Confira o CPF ou CNPJ'],
  ['documento vazio', { code: 'parameter_invalid_empty', param: 'payment_method_data[boleto][tax_id]' }, 'documento', 'Confira o CPF ou CNPJ'],
  ['documento faltando', { code: 'parameter_missing', param: 'payment_method_data[boleto]' }, 'documento', 'Confira o CPF ou CNPJ'],
  ['CEP inválido', { code: 'postal_code_invalid', message: 'Invalid postal code for Brazil. Must be an eight-digit code registered by Correios.' }, 'cep', 'Confira o CEP'],
  ['CEP faltando', { code: 'parameter_missing', param: 'billing_details[address][postal_code]' }, 'cep', 'Confira o CEP'],
  ['UF inválida (sem código nem parâmetro)', { message: 'Invalid BR state code.' }, 'estado', 'Confira o estado (UF)'],
  ['UF faltando', { code: 'parameter_missing', param: 'billing_details[address][state]' }, 'estado', 'Confira o estado (UF)'],
  ['cidade faltando', { code: 'parameter_missing', param: 'billing_details[address][city]' }, 'cidade', 'Confira a cidade'],
  ['rua faltando', { code: 'parameter_missing', param: 'billing_details[address][line1]' }, 'endereco', 'Confira a rua e o número'],
  ['nome faltando', { code: 'parameter_missing', param: 'billing_details[name]' }, 'nome', 'Confira o nome completo ou a razão social'],
  ['email faltando', { code: 'parameter_missing', param: 'billing_details[email]' }, 'email', 'Confira o email'],
  ['email inválido', { code: 'email_invalid', param: 'payment_method_data[billing_details][email]' }, 'email', 'Confira o email'],
  ['email inválido no cliente do Stripe', { code: 'email_invalid', param: 'email' }, 'email', 'Confira o email'],
];

const NOSSOS: Array<[string, Record<string, unknown>]> = [
  ['boleto não ativado na conta', { type: INVALIDO, code: 'payment_intent_invalid_parameter', param: 'payment_method_types', message: 'The payment method type "boleto" is invalid. Please ensure the provided type is activated in your dashboard' }],
  ['boleto não ativado, formato antigo', { type: INVALIDO, message: 'The payment method type provided: boleto is invalid. Please ensure the provided type is activated in your dashboard.' }],
  ['país que nós mandamos', { type: INVALIDO, code: 'country_code_invalid', message: "'US' is not a valid country for a Brazilian address ('BR' required)." }],
  ['chave recusada', { type: 'StripeAuthenticationError', statusCode: 401 }],
  ['sem permissão', { type: 'StripePermissionError' }],
  ['Stripe fora do ar', { type: 'StripeAPIError', statusCode: 500 }],
  ['sem conexão', { type: 'StripeConnectionError' }],
  ['limite de pedidos', { type: 'StripeRateLimitError' }],
  ['chave de idempotência', { type: 'StripeIdempotencyError', message: 'Keys for idempotent requests can only be used with the same parameters' }],
  ['preço que sumiu', { type: INVALIDO, code: 'resource_missing', param: 'items[0][price]' }],
];

describe('classificar a recusa', () => {
  it.each(DO_PAGADOR)('%s: dado do pagador, com o campo na frase', (_n, erro, campo, frase) => {
    const m = classificarRecusa({ type: INVALIDO, ...erro });
    expect(m).toEqual({ classe: 'pagador', campo });
    for (const momento of ['assinar', 'renovacao', 'gerar_novo'] as const) {
      const r = respostaDaRecusa(m, momento);
      expect(r).toMatchObject({ status: 422, code: 'pagador_recusado' });
      expect(r.mensagem).toContain(frase);
    }
  });

  it.each(NOSSOS)('%s: não é o cliente', (_n, erro) => {
    const m = classificarRecusa(erro);
    expect(m).toEqual({ classe: 'nosso', campo: null });
    expect(respostaDaRecusa(m, 'assinar')).toEqual({ mensagem: MSG_NOSSO_ASSINAR, status: 503, code: 'boleto_fora_do_stripe' });
    expect(respostaDaRecusa(m, 'gerar_novo').mensagem).toBe(MSG_NOSSO_NOVO);
  });

  it.each([
    ['código novo do Stripe', { type: INVALIDO, code: 'codigo_que_nao_existe', message: 'Something new.' }],
    ['parâmetro que não é do pagador', { type: INVALIDO, code: 'parameter_unknown', param: 'foo' }],
    ['recusa de cartão sem campo', { type: 'StripeCardError', code: 'card_declined', decline_code: 'generic_decline' }],
    ['erro sem forma', new Error('qualquer')],
    ['nada', null],
  ])('%s: desconhecida, frase neutra', (_n, erro) => {
    const m = classificarRecusa(erro);
    expect(m).toEqual({ classe: 'desconhecida', campo: null });
    expect(respostaDaRecusa(m, 'assinar')).toEqual({ mensagem: MSG_DESCONHECIDA_ASSINAR, status: 502, code: 'boleto_recusado' });
    expect(respostaDaRecusa(m, 'gerar_novo').mensagem).toBe(MSG_DESCONHECIDA_NOVO);
  });

  it('só a frase do pagador manda conferir dados; a nossa diz que não é dos dados, como o dono pediu', () => {
    expect(MSG_NOSSO_ASSINAR).toContain('Não é problema nos seus dados. Assine com cartão ou tente mais tarde.');
    for (const m of [MSG_NOSSO_ASSINAR, MSG_NOSSO_NOVO, MSG_DESCONHECIDA_ASSINAR, MSG_DESCONHECIDA_NOVO]) {
      expect(m).not.toMatch(/confira|CPF|CNPJ|CEP/i);
      expect(m).not.toMatch(/[-–—]/);
    }
    // Quem já paga por boleto não tem o caminho do cartão nesse botão.
    for (const m of [MSG_NOSSO_NOVO, MSG_DESCONHECIDA_NOVO]) expect(m).not.toMatch(/cartão/i);
  });
});

describe('a mensagem guardada não leva dado pessoal', () => {
  it('a frase fixa do Stripe passa inteira', () => {
    expect(limparMensagem(DOC, NOTA)).toBe(DOC);
    expect(limparMensagem(EMPRESA, NOTA)).toBe(EMPRESA);
    expect(limparMensagem('Invalid postal code for Brazil. Must be an eight-digit code registered by Correios.', NOTA)).toContain('eight-digit');
  });

  it.each([
    ['email', 'Invalid email address: outra.pessoa@example.com', /outra|example\.com/],
    ['email sem arroba', 'Invalid email address: nao-e-email', /nao-e-email/],
    ['nome', 'Name FULANO COMÉRCIO LTDA is not allowed', /fulano/i],
    ['rua e cidade', 'Address Rua Exemplo, Fortaleza was not found', /exemplo|fortaleza/i],
    ['CNPJ só algarismos', 'Tax id 11222333000181 refused', /\d{3}/],
    ['CNPJ com pontuação, de outra empresa', 'Tax id 11.444.777/0001-61 refused', /\d{3}/],
    ['CPF com pontuação', 'Tax id 111.444.777-35 refused', /\d{3}/],
    ['CEP', 'Postal code 01001-000 refused', /\d{3}/],
    ['ids do Stripe', "No such customer: 'cus_FAKE123' at pi_FAKE456", /cus_|pi_/],
  ])('%s', (_n, msg, proibido) => {
    expect(limparMensagem(msg, NOTA)).not.toMatch(proibido);
  });

  it('vazio é null; texto grande é cortado', () => {
    expect(limparMensagem('', NOTA)).toBeNull();
    expect(limparMensagem(undefined, null)).toBeNull();
    expect(limparMensagem('erro '.repeat(500), null)!.length).toBeLessThanOrEqual(400);
  });
});

it('a linha guarda código, parâmetro, pedido, HTTP, fatura e momento', () => {
  const erro = { type: INVALIDO, code: 'tax_id_invalid', requestId: 'req_FAKE1', statusCode: 400, message: EMPRESA };
  expect(linhaDaRecusa(erro, { contaId: 'conta', momento: 'renovacao', faturaId: 'in_FAKE1', pagador: NOTA })).toEqual({
    p_conta: 'conta', p_momento: 'renovacao', p_classe: 'pagador', p_campo: 'documento', p_tipo: INVALIDO, p_codigo: 'tax_id_invalid',
    p_codigo_recusa: null, p_parametro: null, p_mensagem: EMPRESA, p_pedido: 'req_FAKE1', p_status: 400, p_fatura: 'in_FAKE1',
  });
});

describe('o que o superadmin lê', () => {
  it('de quem é o problema, e o caso do documento da própria empresa explicado', () => {
    expect(rotuloDaRecusa({ classe: 'pagador', campo: 'cep' }).texto).toBe('Dado do cliente: CEP');
    expect(rotuloDaRecusa({ classe: 'nosso', campo: null }).texto).toBe('Nosso ou do Stripe');
    expect(rotuloDaRecusa({ classe: 'desconhecida', campo: null }).texto).toBe('Motivo desconhecido');
    expect(explicacaoDaRecusa({ classe: 'pagador', momento: 'assinar', mensagem: EMPRESA })).toContain('própria empresa');
    expect(explicacaoDaRecusa({ classe: 'pagador', momento: 'assinar', mensagem: DOC })).toContain('O cliente precisa corrigir');
    expect(explicacaoDaRecusa({ classe: 'nosso', momento: 'renovacao', mensagem: null })).toContain('tentado de novo sozinho');
    expect(momentoDaRecusa({ momento: 'gerar_novo' })).toBe('Gerar novo boleto');
  });
});
