/**
 * Texto livre que vai para o registro de erros do site (checkup 2026-12, S11
 * passo 2). A mensagem de um erro pode trazer o que a pessoa digitou ou o que
 * veio do banco: email, telefone, id de linha, chave, endereço com código.
 * Tudo isso vira um marcador antes de sair do navegador, e de novo no
 * servidor (supabase/functions/_shared/erros-do-site.ts importa este arquivo).
 *
 * Arquivo puro, sem import: o Deno lê o mesmo arquivo.
 */
const URL_COMPLETA = /\b(?:https?|wss?):\/\/[^\s"'<>]+/gi;
const EMAIL = /[A-Za-z0-9._%+-]+(?:@|%40)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const JWT = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)?/g;
const CHAVE = /\b(?:sb_(?:publishable|secret)_|sk_|pk_|rk_|whsec_|cus_|sub_|pi_|acct_|in_|ch_)[A-Za-z0-9_]+/g;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
// Oito algarismos ou mais, com ou sem espaço, ponto, traço, parênteses e "+".
const TELEFONE_OU_DOCUMENTO = /\+?\(?\d[\d\s().-]{6,}\d/g;
const SEQUENCIA_LONGA = /\b[A-Za-z0-9_-]{32,}\b/g;

function contaAlgarismos(s: string): number {
  return (s.match(/\d/g) ?? []).length;
}

export function limparTextoLivre(texto: unknown, maximo: number): string | null {
  if (typeof texto !== 'string') return null;
  let s = texto
    .replace(URL_COMPLETA, ':endereco')
    .replace(EMAIL, ':email')
    .replace(JWT, ':codigo')
    .replace(CHAVE, ':codigo')
    .replace(UUID, ':id')
    .replace(TELEFONE_OU_DOCUMENTO, (m) => (contaAlgarismos(m) >= 8 ? ':numero' : m))
    .replace(SEQUENCIA_LONGA, ':codigo')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return null;
  if (s.length > maximo) s = `${s.slice(0, maximo - 1)}…`;
  return s;
}
