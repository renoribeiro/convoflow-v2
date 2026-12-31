// =============================================================================
// meta-sem-telefone.ts — mensagem da Meta de quem usa nome de usuário
// =============================================================================
// 2026-12-31. A Meta avisa (documentação de nomes de usuário do WhatsApp) que,
// quando a pessoa ativa um nome de usuário, o webhook pode vir SEM `from` e
// sem `contacts[].wa_id` (o telefone): no lugar vem um identificador da pessoa
// no escopo da empresa (BSUID), em `messages[].from_user_id` e
// `contacts[].user_id`.
//
// O ConvoFlow ainda não atende quem chega só com BSUID (contato, conversa e
// resposta dependem do telefone). Por enquanto: a mensagem é registrada como
// ignorada (motivo meta_sem_telefone) GUARDANDO o BSUID, e o Superadmin recebe
// um aviso no sino no máximo uma vez por dia (gatilho no banco,
// 20270104000001). O que falta para atender de verdade está em
// docs/RUNBOOK_mensagens_ignoradas.md.
// =============================================================================

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** O BSUID da pessoa que mandou a mensagem, se a Meta mandou; null se não. */
export function bsuidDaMensagemMeta(
  value: { contacts?: unknown } | null | undefined,
  msg: { from_user_id?: unknown } | null | undefined,
): string | null {
  const direto = texto(msg?.from_user_id);
  if (direto) return direto;
  const contatos = Array.isArray(value?.contacts) ? value!.contacts as Array<{ user_id?: unknown; wa_id?: unknown }> : [];
  // Só quando não há dúvida de qual contato é (um só no bloco e sem telefone).
  const semTelefone = contatos.filter((c) => !texto(c?.wa_id) && texto(c?.user_id));
  return semTelefone.length === 1 ? texto(semTelefone[0]?.user_id) : null;
}
