import type { BrowserContext, Route } from '@playwright/test';
import { IDS } from './supabaseMock';
import {
  datasDoVencimento,
  estadoParaTela,
  type BoletoDaConta,
  type EstadoDoBoleto,
} from '../../supabase/functions/_shared/boleto';

/**
 * Boleto (sessão 3) no backend falso: a edge function cobranca-boleto e o
 * painel do superadmin. O estado sai da MESMA função do servidor
 * (estadoParaTela), a partir de linhas de public.boletos inventadas: a tela é
 * testada contra o formato de verdade. Ids do Stripe com FAKE.
 *
 * Sem estas rotas, o backend falso responde `{}` a cobranca-boleto, que a
 * tela lê como "sem boleto": é o que todo cliente vê com o interruptor
 * desligado, e as outras specs (visual inclusive) ficam iguais.
 */

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
};
export const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const preflight = (route: Route) => route.fulfill({ status: 204, headers: CORS });

export const SUB = 'sub_FAKEatual';
const DIA = 86_400_000;
export const NUMERO = '23790.00009 00000.000000 00000.000000 1 00000000049990';
export const URL_BOLETO = 'https://payments.stripe.com/boleto/voucher/FAKE';
export const URL_PDF = 'https://payments.stripe.com/boleto/voucher/FAKE/pdf';

/** Uma linha de public.boletos que vence `venceEmDias` dias a partir de agora. */
export function linhaDoBoleto(p: Partial<BoletoDaConta> & { venceEmDias: number; boletoValeDias?: number }): BoletoDaConta {
  const { venceEmDias, boletoValeDias = venceEmDias, ...resto } = p;
  const vence = new Date(Date.now() + venceEmDias * DIA);
  const { emAtrasoDesde, bloqueiaEm } = datasDoVencimento(vence);
  return {
    stripe_invoice_id: `in_FAKE${Math.abs(venceEmDias)}${resto.primeira ? 'p' : 'r'}`,
    tenant_id: IDS.tenant,
    stripe_subscription_id: SUB,
    primeira: false,
    situacao: 'aberto',
    valor_centavos: 49990,
    vence_em: vence.toISOString(),
    em_atraso_desde: emAtrasoDesde.toISOString(),
    bloqueia_em: bloqueiaEm.toISOString(),
    stripe_payment_intent_id: 'pi_FAKE',
    boleto_numero: NUMERO,
    boleto_url: URL_BOLETO,
    boleto_pdf: URL_PDF,
    boleto_vence_em: new Date(Date.now() + boletoValeDias * DIA).toISOString(),
    geracoes: 1,
    fatura_url: 'https://invoice.stripe.com/i/FAKE',
    pago_em: null,
    created_at: new Date(Date.now() - DIA).toISOString(),
    ...resto,
  };
}

/** O estado que a edge function devolveria para estas linhas. */
export function estadoDe(linhas: BoletoDaConta[], { liberado = true, assinatura = SUB as string | null } = {}): EstadoDoBoleto {
  return estadoParaTela(linhas, assinatura, liberado, new Date());
}

export interface Chamada {
  acao: string;
  [k: string]: unknown;
}

/**
 * cobranca-boleto falsa. `estado()` é lido a cada pedido (a spec troca o que
 * ele devolve depois de "Gerar novo boleto"); `responder` decide assinar e
 * gerar_novo. Toda chamada fica em `chamadas`.
 */
export async function servirCobrancaBoleto(
  context: BrowserContext,
  {
    estado,
    responder = () => ({ status: 400, body: { error: 'Ação desconhecida.' } }),
  }: {
    estado: () => EstadoDoBoleto | Record<string, never>;
    responder?: (c: Chamada) => { status?: number; body: unknown };
  },
): Promise<Chamada[]> {
  const chamadas: Chamada[] = [];
  await context.route(/\/functions\/v1\/cobranca-boleto/, (route) => {
    if (route.request().method() === 'OPTIONS') return preflight(route);
    const corpo = (route.request().postDataJSON() ?? {}) as Chamada;
    chamadas.push(corpo);
    if (corpo.acao === 'estado') return json(route, { ok: true, ...estado() });
    const r = responder(corpo);
    return json(route, r.body, r.status ?? 200);
  });
  return chamadas;
}

/** tenant_access_state: a Conta trancada (tela de bloqueio). */
export async function contaTrancada(context: BrowserContext) {
  await context.route(/\/rest\/v1\/rpc\/tenant_access_state/, (route) =>
    route.request().method() === 'OPTIONS' ? preflight(route) : json(route, [{ unlocked: false, source: 'locked' }]),
  );
}

/** A linha da Conta do Gerente (toda leitura de tenants devolve esta). */
export async function linhaDaConta(context: BrowserContext, campos: Record<string, unknown>) {
  const conta = {
    id: IDS.tenant, name: 'Conta Exemplo', slug: 'conta-exemplo', kind: 'account', parent_tenant_id: null, status: 'active',
    subscription_id: null, subscription_status: null, trial_ends_at: null, subscription_will_cancel: false,
    subscription_cancel_at: null, manual_access_granted: false, store_slots_included: 5, store_slots_extra: 0,
    settings: {}, ...campos,
  };
  await context.route(/\/rest\/v1\/tenants/, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return preflight(route);
    const objeto = (req.headers()['accept'] ?? '').includes('pgrst.object');
    return json(route, objeto ? conta : [conta]);
  });
}

/** Dados para a nota fiscal completos (inventados). */
export async function dadosDaNotaCompletos(context: BrowserContext) {
  const linha = {
    tenant_id: IDS.tenant, person_type: 'cnpj', tax_id: '11222333000181', legal_name: 'Fulano Comércio Ltda',
    cep: '60000000', street: 'Rua Exemplo', number: '100', complement: null, district: 'Centro', city: 'Fortaleza',
    city_ibge_code: '2304400', state: 'CE', invoice_email: 'nota@exemplo.com.br', cpf_cidade_confirmada_em: null,
    created_at: '2026-10-13T12:00:00Z', updated_at: '2026-10-13T12:00:00Z', updated_by: IDS.user,
  };
  await context.route(/\/rest\/v1\/tenant_billing_details/, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return preflight(route);
    const objeto = (req.headers()['accept'] ?? '').includes('pgrst.object');
    return json(route, objeto ? linha : [linha]);
  });
}

/** Linhas de public.boletos_painel() para o Faturamento do superadmin. */
export function linhaDoPainel(l: BoletoDaConta, conta: string, extra: Record<string, unknown> = {}) {
  const agora = Date.now();
  const aberto = l.situacao === 'aberto';
  return {
    conta_id: l.tenant_id, conta, subscription_status: 'active', assinatura_atual: true,
    stripe_invoice_id: l.stripe_invoice_id, primeira: l.primeira, situacao: l.situacao,
    valor_centavos: l.valor_centavos, vence_em: l.vence_em, bloqueia_em: l.primeira ? null : l.bloqueia_em,
    boleto_url: l.boleto_url, boleto_pdf: l.boleto_pdf, boleto_vence_em: l.boleto_vence_em, fatura_url: l.fatura_url,
    pago_em: l.pago_em ?? null, geracoes: l.geracoes,
    em_atraso: aberto && !l.primeira && Date.parse(l.em_atraso_desde) <= agora,
    bloqueado: aberto && !l.primeira && Date.parse(l.bloqueia_em) <= agora,
    created_at: l.created_at ?? new Date(agora).toISOString(),
    ...extra,
  };
}

export async function servirPainelDeBoletos(context: BrowserContext, linhas: unknown[]) {
  await context.route(/\/rest\/v1\/rpc\/boletos_painel/, (route) =>
    route.request().method() === 'OPTIONS' ? preflight(route) : json(route, linhas),
  );
}

/** Uma linha de public.boleto_recusas_painel(). */
export function linhaRecusada(conta: string, extra: Record<string, unknown> = {}) {
  return {
    id: 'aaaaaaaa-0000-4000-8000-0000000000b1', conta_id: IDS.tenant, conta, momento: 'assinar', classe: 'pagador', campo: 'documento',
    tipo: 'StripeInvalidRequestError', codigo: 'tax_id_invalid', codigo_recusa: null, parametro: null,
    mensagem: 'The provided Brazilian tax id does not appear to be valid. Please provide a valid CPF or CNPJ.',
    pedido: 'req_FAKE1', status_http: 400, stripe_invoice_id: 'in_FAKE1', created_at: '2026-12-16T14:06:49Z', ...extra,
  };
}

export async function servirRecusas(context: BrowserContext, linhas: unknown[]) {
  await context.route(/\/rest\/v1\/rpc\/boleto_recusas_painel/, (route) =>
    route.request().method() === 'OPTIONS' ? preflight(route) : json(route, linhas),
  );
}
