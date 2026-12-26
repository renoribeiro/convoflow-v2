// =============================================================================
// aviso-do-numero-meta.ts — o aviso do sino quando a Meta restringe um número
// oficial, muda a situação da conta dele ou baixa a qualidade (meta-webhook).
//
// Checkup C31 (2026-12): o aviso ia para todos os perfis da Loja, inclusive
// Atendentes e perfis suspensos, não chegava ao Gerente da Conta, e o texto
// trazia o caminho de um arquivo interno e códigos crus em inglês.
//
// Quem recebe: o Gestor ativo da Loja, o Gerente ativo da Conta (ou da própria
// Loja, se ela não tiver Conta acima) e os Superadmins ativos. Uma pessoa só
// recebe uma vez, mesmo com dois perfis.
//
// Puro (sem Deno, sem banco): testado no Vitest em
// src/lib/whatsapp/avisoDoNumeroMeta.test.ts.
// =============================================================================

export interface PerfilParaAviso {
  user_id: string | null;
  role: string | null;
  status: string | null;
  tenant_id: string | null;
}

/** As pessoas (user_id) que recebem o aviso do número da Loja `lojaId`. */
export function quemRecebeAvisoDoNumero(
  perfis: PerfilParaAviso[],
  lojaId: string,
  contaId: string | null,
): string[] {
  const ids = new Set<string>();
  for (const p of perfis) {
    if (!p.user_id || p.status !== 'active') continue;
    const recebe =
      p.role === 'superadmin' ||
      (p.role === 'gestor' && p.tenant_id === lojaId) ||
      (p.role === 'gerente' && (p.tenant_id === lojaId || (contaId !== null && p.tenant_id === contaId)));
    if (recebe) ids.add(p.user_id);
  }
  return [...ids];
}

const NOME_DA_QUALIDADE: Record<string, string> = {
  RED: 'vermelha',
  YELLOW: 'amarela',
  GREEN: 'verde',
};

export function textoNumeroRestrito(nome: string): string {
  return (
    `A Meta restringiu o número "${nome}". Pare as campanhas desse número e confira as mensagens enviadas. ` +
    'Se precisar de ajuda, fale com o suporte do ConvoFlow.'
  );
}

export function textoContaDoNumeroMudou(nome: string): string {
  return `A Meta mudou a situação da conta do número "${nome}". Confira o número em Números de WhatsApp.`;
}

export function textoQualidadeCaiu(nome: string, qualidade?: string | null): string {
  const cor = qualidade ? NOME_DA_QUALIDADE[qualidade.toUpperCase()] : undefined;
  return (
    `A Meta baixou a qualidade do número "${nome}"${cor ? ` (nota: ${cor})` : ''}. ` +
    'Envie menos mensagens em massa por alguns dias para não ser restrito.'
  );
}
