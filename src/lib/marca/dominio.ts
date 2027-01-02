/**
 * Domínios: qual marca o endereço do site pede.
 *
 * Os domínios do ConvoFlow abrem como ConvoFlow sem perguntar ao banco (nem
 * um pedido a mais para quem já é cliente). Qualquer outro domínio pergunta
 * à função pública `marca_do_dominio`; desconhecido abre como ConvoFlow.
 *
 * A mesma lista de domínios reservados está na regra da tabela
 * `marca_dominios` (migração 20261127000001): nenhum domínio do ConvoFlow
 * vira marca de Revenda.
 */

/** "Revenda.Exemplo.com.br:443." → "revenda.exemplo.com.br". */
export function normalizarDominio(entrada: string | null | undefined): string {
  return (entrada ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');
}

// Arquivo puro: o servidor também importa (supabase/functions/_shared/dominios-marca.ts).
const DOMINIOS_DO_CONVOFLOW = new Set([
  'convoflow.com.br',
  'convoflow.vercel.app',
  'www.convoflow.vercel.app',
  'convoflow-mauve.vercel.app',
  'convoflow-revenda-teste.vercel.app',
  'localhost',
  '127.0.0.1',
]);

// Segundo nível do registro.br e parecidos: "empresa.com.br" é raiz, não
// subdomínio. Só serve para a recomendação na tela; quem decide o registro
// certo (CNAME ou A) é o Vercel, pelo `apexName`.
const SEGUNDO_NIVEL = new Set([
  'com', 'net', 'org', 'edu', 'gov', 'art', 'eco', 'app', 'blog', 'dev', 'ind', 'inf',
  'med', 'nom', 'adv', 'eng', 'arq', 'srv', 'tur', 'tv', 'co',
]);

/** "empresa.com.br" e "empresa.com" são raiz; "app.empresa.com.br" é subdomínio. */
export function pareceDominioRaiz(dominio: string): boolean {
  const partes = normalizarDominio(dominio).split('.').filter(Boolean);
  if (partes.length <= 2) return true;
  const [, meio = '', fim = ''] = partes;
  return partes.length === 3 && fim.length === 2 && SEGUNDO_NIVEL.has(meio);
}

/** Domínio que é do próprio ConvoFlow (e nunca de Revenda). */
export function dominioDoConvoFlow(dominio: string): boolean {
  const d = normalizarDominio(dominio);
  return DOMINIOS_DO_CONVOFLOW.has(d) || d.endsWith('.convoflow.com.br');
}

const FORMATO = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/** Por que o domínio não serve para uma marca; `null` quando serve. */
export function problemaDoDominio(dominio: string): string | null {
  const d = normalizarDominio(dominio);
  if (!d) return 'Escreva o domínio.';
  if (d.length > 253 || !FORMATO.test(d)) return `"${d}" não é um domínio. Exemplo: app.suaempresa.com.br`;
  if (dominioDoConvoFlow(d)) return `"${d}" é um endereço do ConvoFlow e não pode ser de uma Revenda.`;
  return null;
}
