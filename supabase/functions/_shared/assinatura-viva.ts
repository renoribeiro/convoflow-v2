// =============================================================================
// assinatura-viva — nunca uma segunda assinatura enquanto a primeira vive
// =============================================================================
// Antes de criar uma assinatura (cartão: create-checkout-session; boleto:
// cobranca-boleto › assinar), perguntamos ao STRIPE, não só à linha da Conta:
// a linha pode estar atrasada em relação ao webhook. Uma assinatura que não
// está "canceled" nem "incomplete_expired" ainda cobra: criar outra cobraria
// duas vezes.
//
// Depois disso, as faturas em aberto que sobraram de assinaturas encerradas
// têm a cobrança automática desligada (auto_advance: false). A mensalidade
// continua devida (Termos 4.5), mas o Stripe não a cobra sozinho no cartão
// novo. Prova no Stripe de teste: scripts/boleto-teste/prova-cancelamento.ts.
//
// Puro (sem Deno, sem rede): o Vitest alcança. As chamadas ao Stripe entram
// pela porta AssinaturasNoStripe.
// =============================================================================

/** Status em que a assinatura já não cobra nada. Todo o resto ainda cobra. */
export const STATUS_ENCERRADOS = ['canceled', 'incomplete_expired'] as const;

export function assinaturaAindaViva(status: string | null | undefined): boolean {
  if (!status) return false;
  return !(STATUS_ENCERRADOS as readonly string[]).includes(status);
}

export interface AssinaturaResumida {
  id: string;
  status: string;
}

export interface FaturaResumida {
  id: string;
  status: string | null;
  auto_advance: boolean | null;
  subscription: string | null;
}

export interface AssinaturasNoStripe {
  /** Todas as assinaturas do cliente, de qualquer status. */
  listarAssinaturas(clienteId: string): Promise<AssinaturaResumida[]>;
  /** As faturas em aberto do cliente. */
  listarFaturasAbertas(clienteId: string): Promise<FaturaResumida[]>;
  desligarCobrancaAutomatica(faturaId: string): Promise<void>;
}

export const MSG_ASSINATURA_VIVA = {
  pendente:
    'Esta Conta ainda tem uma assinatura, com mensalidade em aberto. Não é preciso assinar de novo: atualize o cartão e pague o que está em aberto, e o acesso volta quando o pagamento for confirmado.',
  incompleta:
    'O primeiro pagamento desta assinatura ainda não terminou. Conclua o pagamento em aberto ou espere: se ele não for concluído, é desfeito sozinho em até 1 dia, e aí dá para assinar de novo.',
  ativa:
    'Esta Conta já tem uma assinatura ativa. Clique em "Já paguei, reconferir acesso" para atualizar a tela.',
  semResposta:
    'Não conseguimos conferir a assinatura antiga agora. Nada foi cobrado. Tente de novo em alguns minutos.',
} as const;

export type ConferenciaAntesDeAssinar =
  | { ok: true; faturasDesligadas: number }
  | { ok: false; status: 409 | 503; codigo: 'assinatura_viva' | 'stripe_sem_resposta'; mensagem: string; assinaturaStatus?: string };

/** Qual assinatura viva impede, e com que frase. Pura. */
export function assinaturaQueImpede(assinaturas: readonly AssinaturaResumida[]): { status: string; mensagem: string } | null {
  const viva = assinaturas.find((a) => assinaturaAindaViva(a.status));
  if (!viva) return null;
  if (viva.status === 'incomplete') return { status: viva.status, mensagem: MSG_ASSINATURA_VIVA.incompleta };
  if (viva.status === 'active' || viva.status === 'trialing') return { status: viva.status, mensagem: MSG_ASSINATURA_VIVA.ativa };
  return { status: viva.status, mensagem: MSG_ASSINATURA_VIVA.pendente };
}

/**
 * Faturas em aberto que o Stripe ainda cobraria sozinho e que não são de uma
 * assinatura viva. Pura.
 */
export function faturasParaNaoCobrarSozinho(
  faturas: readonly FaturaResumida[],
  assinaturas: readonly AssinaturaResumida[],
): string[] {
  const vivas = new Set(assinaturas.filter((a) => assinaturaAindaViva(a.status)).map((a) => a.id));
  return faturas
    .filter((f) => f.status === 'open' && f.auto_advance !== false && !(f.subscription && vivas.has(f.subscription)))
    .map((f) => f.id);
}

/**
 * Confere no Stripe antes de criar uma assinatura nova. Sem cliente no Stripe
 * (Conta que nunca assinou), não há o que conferir. Sem resposta do Stripe,
 * recusa: na dúvida, não cobra duas vezes.
 */
export async function conferirAntesDeAssinarDeNovo(
  stripe: AssinaturasNoStripe,
  clienteId: string | null | undefined,
): Promise<ConferenciaAntesDeAssinar> {
  if (!clienteId) return { ok: true, faturasDesligadas: 0 };

  let assinaturas: AssinaturaResumida[];
  let faturas: FaturaResumida[];
  try {
    assinaturas = await stripe.listarAssinaturas(clienteId);
  } catch {
    return { ok: false, status: 503, codigo: 'stripe_sem_resposta', mensagem: MSG_ASSINATURA_VIVA.semResposta };
  }

  const impede = assinaturaQueImpede(assinaturas);
  if (impede) {
    return { ok: false, status: 409, codigo: 'assinatura_viva', mensagem: impede.mensagem, assinaturaStatus: impede.status };
  }

  try {
    faturas = await stripe.listarFaturasAbertas(clienteId);
    const desligar = faturasParaNaoCobrarSozinho(faturas, assinaturas);
    for (const id of desligar) await stripe.desligarCobrancaAutomatica(id);
    return { ok: true, faturasDesligadas: desligar.length };
  } catch {
    return { ok: false, status: 503, codigo: 'stripe_sem_resposta', mensagem: MSG_ASSINATURA_VIVA.semResposta };
  }
}

/** A porta com o cliente oficial do Stripe (stripe-node). */
// deno-lint-ignore no-explicit-any
export function portaDoStripe(stripe: any): AssinaturasNoStripe {
  return {
    async listarAssinaturas(clienteId) {
      const r = await stripe.subscriptions.list({ customer: clienteId, status: 'all', limit: 100 });
      return (r.data ?? []).map((s: { id: string; status: string }) => ({ id: s.id, status: s.status }));
    },
    async listarFaturasAbertas(clienteId) {
      const r = await stripe.invoices.list({ customer: clienteId, status: 'open', limit: 100 });
      return (r.data ?? []).map((f: { id: string; status: string | null; auto_advance?: boolean | null; subscription?: string | { id: string } | null; parent?: { subscription_details?: { subscription?: string } } }) => ({
        id: f.id,
        status: f.status,
        auto_advance: f.auto_advance ?? null,
        subscription: typeof f.subscription === "string" ? f.subscription : f.subscription?.id ?? f.parent?.subscription_details?.subscription ?? null,
      }));
    },
    async desligarCobrancaAutomatica(faturaId) {
      await stripe.invoices.update(faturaId, { auto_advance: false }, { idempotencyKey: `convoflow-fatura-antiga:${faturaId}` });
    },
  };
}
