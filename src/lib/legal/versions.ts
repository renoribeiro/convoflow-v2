// =============================================================================
// Versões dos Termos de Uso e da Política de Privacidade
// =============================================================================
// Cada versão é a data de "Última atualização" do texto e tem o dia em que
// passa a valer. Uma versão anunciada fica publicada ANTES de valer (o cliente
// lê o que vai mudar), mas só a versão EM VIGOR é a que o cadastro aceita e a
// que a página abre sem escolha (desde 2026-12-22, achado C09 do checkup).
//
// Arquivo puro, sem import de nada: a edge function public-signup lê este mesmo
// arquivo (o servidor recusa com 409 um aceite que não seja a versão em vigor no
// dia, em Brasília). Não acrescente import aqui.
//
// O texto de cada versão mora em src/components/legal/textos/ (um arquivo por
// versão, nunca editado depois de publicado); src/lib/legal/versoes.test.ts
// confere que toda versão daqui tem texto, e o contrário.
//
// Quem já é cliente é avisado 30 dias antes de a versão nova valer: as datas e
// o texto desse aviso moram em ./avisoDosTermos.ts, e o dia em que passa a valer
// tem de ser o mesmo dos dois lados (o teste confere).
//
// Versão nova: docs/RUNBOOK_aviso_legal.md.
// =============================================================================

export interface VersaoDoTexto {
  /** "aaaa-mm-dd": a data de "Última atualização" do texto. */
  versao: string;
  /**
   * "aaaa-mm-dd": o dia em que passa a valer (Brasília). null = já valia quando
   * esta lista começou (não sabemos dizer desde quando, então não dizemos).
   */
  valeDesde: string | null;
}

/**
 * Termos de Uso.
 * - 2026-11-09: sessão 2 do cadastro (4.3 com o cartão antes do uso, um teste
 *   por CNPJ ou CPF e os limites do teste; 4.4 com o arrependimento junto do
 *   teste e a devolução à mão). Em vigor até 08/01/2027.
 * - 2026-12-10: Agentes de IA (4.1, 4.3, 4.7 e a nova 8.4). Anunciada em
 *   10/12/2026 (aviso termos-2026-12-10), vale desde 09/01/2027.
 * - 2026-12-29: checkup 2026-12, item 4 (Instagram nas seções 2; boleto em 4.2,
 *   4.3, 4.4 e 4.6; cancelamento com mensalidade em atraso em 4.5; lojas
 *   adicionais em 4.1; cobrança da Meta em 4.7; como avisamos, na 10).
 *   Anunciada em 29/12/2026 (aviso termos-2026-12-29), vale desde 28/01/2027.
 */
export const VERSOES_DOS_TERMOS: readonly VersaoDoTexto[] = [
  { versao: '2026-11-09', valeDesde: null },
  { versao: '2026-12-10', valeDesde: '2027-01-09' },
  { versao: '2026-12-29', valeDesde: '2027-01-28' },
];

/**
 * Política de Privacidade.
 * - 2026-11-09: sessão 2 do cadastro (seção 3 com a verificação da Cloudflare,
 *   o CPF ou CNPJ e a impressão do documento; seção 5 com Stripe, Resend e
 *   Cloudflare; seção 7 com os 90 dias dos cadastros). Em vigor até 08/01/2027.
 * - 2026-12-10: Agentes de IA (seções 2, 3, 5, 7 e a nova 12). Anunciada em
 *   10/12/2026, vale desde 09/01/2027.
 * - 2026-12-29: checkup 2026-12, item 4 (Instagram nas seções 1, 2, 3 e 6;
 *   boleto nas 3 e 7; a lista completa de quem recebe dados na 5; o que o
 *   servidor Evolution guarda na 6; Turnstile e a fonte na 9; como avisamos, na
 *   10). Anunciada em 29/12/2026, vale desde 28/01/2027.
 */
export const VERSOES_DA_POLITICA: readonly VersaoDoTexto[] = [
  { versao: '2026-11-09', valeDesde: null },
  { versao: '2026-12-10', valeDesde: '2027-01-09' },
  { versao: '2026-12-29', valeDesde: '2027-01-28' },
];

/** O dia de Brasília, "aaaa-mm-dd". */
export function diaEmBrasilia(agora: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}

/** A versão que vale no dia: a última que já começou. */
export function versaoEmVigor(lista: readonly VersaoDoTexto[], dia: string): VersaoDoTexto {
  let emVigor: VersaoDoTexto | null = null;
  for (const v of lista) {
    if (v.valeDesde === null || v.valeDesde <= dia) emVigor = v;
  }
  if (!emVigor) throw new Error(`Nenhuma versão em vigor em ${dia}`);
  return emVigor;
}

export type SituacaoDaVersao = 'em_vigor' | 'futura' | 'anterior';

export function situacaoDaVersao(lista: readonly VersaoDoTexto[], versao: string, dia: string): SituacaoDaVersao {
  const emVigor = versaoEmVigor(lista, dia);
  if (versao === emVigor.versao) return 'em_vigor';
  const v = lista.find((x) => x.versao === versao);
  if (!v) throw new Error(`Versão desconhecida: ${versao}`);
  return v.valeDesde !== null && v.valeDesde > dia ? 'futura' : 'anterior';
}

/** A versão que vem logo depois desta na lista (ou null). */
export function versaoSeguinte(lista: readonly VersaoDoTexto[], versao: string): VersaoDoTexto | null {
  const i = lista.findIndex((x) => x.versao === versao);
  return i >= 0 && i + 1 < lista.length ? lista[i + 1]! : null;
}

/** As versões anunciadas que ainda não valem, da mais próxima para a mais distante. */
export function versoesFuturas(lista: readonly VersaoDoTexto[], dia: string): VersaoDoTexto[] {
  return lista.filter((v) => v.valeDesde !== null && v.valeDesde > dia);
}

/** "2027-01-09" → "09/01/2027". Sem Date: o fuso não muda o dia. */
export function dataNumerica(iso: string): string {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!p) throw new Error(`Data inválida: ${iso}`);
  return `${p[3]}/${p[2]}/${p[1]}`;
}

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

/** "2026-12-10" → "10 de dezembro de 2026". */
export function dataPorExtenso(iso: string): string {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!p) throw new Error(`Data inválida: ${iso}`);
  return `${Number(p[3])} de ${MESES[Number(p[2]) - 1]} de ${p[1]}`;
}

/** O dia anterior, "aaaa-mm-dd" (para "em vigor até"). Em UTC: só conta o dia. */
export function diaAnterior(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
