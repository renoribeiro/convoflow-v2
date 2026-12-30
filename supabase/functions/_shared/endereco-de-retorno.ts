// =============================================================================
// Endereço para onde o Stripe devolve a pessoa depois do checkout (S20,
// checkup 2026-12).
//
// Antes o retorno era a origem de quem chamou a função. Um outro site, aberto
// no navegador de quem tem sessão, podia pedir o checkout e o Stripe levava a
// pessoa de volta para ele, com o "?checkout=success" na mão. Agora só os dois
// endereços do site valem; qualquer outra origem (ou nenhuma) volta para o www.
//
// Sem Deno e sem import por URL: o Vitest importa este arquivo
// (src/lib/billing/enderecoDeRetorno.test.ts).
// =============================================================================

export const ENDERECO_DO_SITE = 'https://www.convoflow.com.br';

const ENDERECOS_NOSSOS: readonly string[] = [
  'https://www.convoflow.com.br',
  'https://convoflow.com.br',
];

/** A origem, se for um dos nossos endereços; senão, o site no www. */
export function enderecoDeRetorno(origem: string | null | undefined): string {
  const limpa = (origem ?? '').trim().replace(/\/+$/, '');
  return ENDERECOS_NOSSOS.includes(limpa) ? limpa : ENDERECO_DO_SITE;
}
