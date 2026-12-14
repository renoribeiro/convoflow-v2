// =============================================================================
// stripe-cliente — o cliente do Stripe da Conta, um só, para cartão e boleto
// =============================================================================
// Saiu do create-checkout-session sem mudar nada (2026-12-11) para o
// cobranca-boleto usar o MESMO cliente: uma Conta tem um cliente no Stripe,
// pague como pagar.
// =============================================================================

// deno-lint-ignore no-explicit-any
type StripeLike = any;
// deno-lint-ignore no-explicit-any
type DbLike = { from: (table: string) => any };

/** O erro do Stripe para "esse id não existe nesta conta do Stripe". */
export function naoExiste(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === "resource_missing";
}

/**
 * O cliente do Stripe desta Conta: o guardado em tenants.stripe_customer_id se
 * ele ainda existe no Stripe; senão, um novo, gravado na Conta.
 *
 * "Ainda existe" importa: o id guardado pode ser de outra conta do Stripe (a
 * troca de conta do ConvoFlow), do modo de teste, ou de um cliente apagado.
 * Passar um id assim ao checkout derrubaria a assinatura da Conta com um erro
 * que o gerente não entende.
 *
 * A chave de idempotência amarra a criação à Conta e ao id que estava gravado:
 * clique duplo cria UM cliente só (o Stripe devolve o mesmo por 24 h).
 */
export async function clienteDaConta(
  stripe: StripeLike,
  admin: DbLike,
  conta: { tenantId: string; nome: string | null; email: string | null; atual: string | null },
): Promise<string> {
  if (conta.atual) {
    try {
      const existente = await stripe.customers.retrieve(conta.atual);
      if (!(existente as { deleted?: boolean }).deleted) return conta.atual;
    } catch (err) {
      if (!naoExiste(err)) throw err;
    }
  }

  const novo = await stripe.customers.create(
    {
      email: conta.email ?? undefined,
      name: conta.nome ?? undefined,
      metadata: { tenant_id: conta.tenantId },
    },
    { idempotencyKey: `convoflow-cliente:${conta.tenantId}:${conta.atual ?? "nenhum"}` },
  );

  const { error } = await admin
    .from("tenants")
    .update({ stripe_customer_id: novo.id })
    .eq("id", conta.tenantId);
  // Não gravar não impede a venda: o stripe-webhook grava o cliente da
  // assinatura quando o checkout terminar.
  if (error) console.error("Falha ao gravar stripe_customer_id:", error.message);

  return novo.id;
}
