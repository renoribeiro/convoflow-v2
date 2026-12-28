// O aviso aos Superadmins de que a IA parou por chave, crédito ou permissão
// (Gateway 401, 402, 403). Um por dia: quem decide é public.agente_ia_avisar_falha.
// Nunca lança: o aviso não pode derrubar a conversa nem a tela que chamou.

import { codigoDaFalha } from './chamar-ia.ts';

interface ClienteComRpc {
  rpc(nome: string, args: Record<string, unknown>): PromiseLike<{ error: { message: string } | null }>;
}
interface Registro {
  error(mensagem: string, dados?: Record<string, unknown>): void;
}

/** Avisa se o erro for de chave, crédito ou permissão. Devolve o código avisado, ou null. */
export async function avisarSeForFalhaDaChave(
  cliente: ClienteComRpc,
  erro: string | null | undefined,
  registro: Registro,
): Promise<401 | 402 | 403 | null> {
  const codigo = codigoDaFalha(erro);
  if (!codigo) return null;
  try {
    const { error } = await cliente.rpc('agente_ia_avisar_falha', { p_codigo: codigo });
    if (error) registro.error('agente-ia: não avisei a falha da IA', { codigo, erro: error.message });
  } catch (e) {
    registro.error('agente-ia: não avisei a falha da IA', { codigo, erro: e instanceof Error ? e.message : String(e) });
  }
  return codigo;
}
