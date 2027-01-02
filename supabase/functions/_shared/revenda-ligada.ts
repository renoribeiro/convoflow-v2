// =============================================================================
// A chave da Revenda nas funções do servidor (20270105000001)
// =============================================================================
// A Revenda foi ao ar DESLIGADA: a tabela public.revenda_plataforma nasce com
// ligada = false e só a migração da entrega 2 muda isso. Enquanto está
// desligada, as quatro funções da Revenda não fazem nada: não criam Conta, não
// convidam, não mexem em domínio, não falam com o Stripe e não mandam email.
//
// Falha fechada: erro na pergunta, resposta estranha ou banco sem a função
// contam como desligada.
// =============================================================================

export const REVENDA_DESLIGADA_CODE = 'revenda_desligada';

export const MSG_REVENDA_DESLIGADA =
  'A Revenda ainda não foi ligada. Nada pode ser criado, cobrado ou enviado por aqui por enquanto.';

interface BancoComRpc {
  // deno-lint-ignore no-explicit-any
  rpc(nome: string): PromiseLike<{ data: any; error: any }>;
}

/** A Revenda está ligada? Só um `true` de verdade do banco liga. */
export async function revendaLigada(db: BancoComRpc): Promise<boolean> {
  try {
    const { data, error } = await db.rpc('revenda_ligada');
    return !error && data === true;
  } catch {
    return false;
  }
}
