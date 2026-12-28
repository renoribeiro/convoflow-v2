/**
 * "Loja" + o nome da Loja, num lugar só (checkup 2026-12, C16, T24 e C44).
 *
 * Muita Loja já se chama "Loja Centro". Escrever `Loja ${nome}` dava "Abrimos a
 * Loja Loja Centro" na tela e "assistente virtual da Loja Loja Centro" na
 * conversa do Agente de IA. Use esta função em todo texto que põe a palavra
 * "Loja" antes do nome:
 *   lojaComNome('Centro')       → 'Loja Centro'
 *   lojaComNome('Loja Centro')  → 'Loja Centro'
 *   lojaComNome('LOJAS Bia')    → 'LOJAS Bia'
 *   lojaComNome('')             → 'Loja'
 *
 * O banco tem a mesma regra em public.loja_com_nome(text) (migração
 * 20261227000001), para o texto do sino; docs/teste_agente_ia_ajustes.sql
 * confere os mesmos casos de lojaComNome.test.ts.
 *
 * Arquivo puro, sem import de nada: as edge functions leem este mesmo arquivo.
 */
export function lojaComNome(nome: string | null | undefined): string {
  const n = (nome ?? '').replace(/\s+/g, ' ').trim();
  if (!n) return 'Loja';
  return /^lojas?(?![\p{L}\p{N}])/iu.test(n) ? n : `Loja ${n}`;
}
