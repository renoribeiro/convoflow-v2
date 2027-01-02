// =============================================================================
// tolerancia — a conta dos dias de atraso de uma Revenda (fase F5)
// =============================================================================
// REGRA DOS DONOS: Revenda atrasada, os clientes dela funcionam por 7 dias e
// travam no dia 8. Conta sem Revenda: nada muda.
//
//   dia = (hoje em Fortaleza) - (data em que o atraso começou)
//
// O dia em que o atraso começa é o dia 0. Dias 0 a 7 liberam; do dia 8 em
// diante a Conta de cliente e as Lojas dela travam. Pagar libera na hora.
//
// ESTE ARQUIVO É UM ESPELHO. Quem decide é o banco: public.revenda_bloqueia e
// public.conta_acesso (migração 20261127000004), e é de lá que vêm a tela de
// bloqueio, a trava no servidor e os trabalhadores. Aqui a regra existe para a
// tela do Superadmin, para o texto dos avisos e para o Vitest. Mudou aqui,
// mude lá (docs/teste_revenda_bloqueio.sql tem os mesmos casos).
//
// Arquivo puro, sem import com "@/": a função de avisos (Deno) também usa.
// =============================================================================

/** Dias de tolerância. Trava quando o atraso passa disto (dia 8). */
export const TOLERANCIA_DIAS = 7;

/** Os dias em que a Revenda recebe o aviso por email. */
export const DIAS_DOS_AVISOS = [1, 5, 7] as const;

/** O fuso da contagem: o dia vira à meia noite de Fortaleza. */
export const FUSO_DA_CONTAGEM = 'America/Fortaleza';

export type SituacaoDoPagamento = 'em_dia' | 'em_atraso';

const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

function paraDia(iso: string): number | null {
  const m = DATA.exec(iso);
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(t) ? null : Math.round(t / 86_400_000);
}

function deDia(n: number): string {
  return new Date(n * 86_400_000).toISOString().slice(0, 10);
}

/** A data de hoje em Fortaleza, "AAAA-MM-DD". */
export function hojeEmFortaleza(agora: Date = new Date()): string {
  // en-CA escreve AAAA-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_DA_CONTAGEM,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}

/** Dias de atraso hoje (0 no dia em que começou). null sem data válida. */
export function diasDeAtraso(desde: string | null | undefined, agora: Date = new Date()): number | null {
  if (!desde) return null;
  const inicio = paraDia(String(desde).slice(0, 10));
  const hoje = paraDia(hojeEmFortaleza(agora));
  if (inicio === null || hoje === null) return null;
  return hoje - inicio;
}

/** A Revenda trava os clientes agora? Só em atraso há mais de 7 dias. */
export function revendaBloqueia(
  situacao: string | null | undefined,
  desde: string | null | undefined,
  agora: Date = new Date(),
): boolean {
  if (situacao !== 'em_atraso') return false;
  const dias = diasDeAtraso(desde, agora);
  return dias !== null && dias > TOLERANCIA_DIAS;
}

/** O primeiro dia de bloqueio (o dia 8), "AAAA-MM-DD". */
export function diaDoBloqueio(desde: string): string | null {
  const inicio = paraDia(String(desde).slice(0, 10));
  return inicio === null ? null : deDia(inicio + TOLERANCIA_DIAS + 1);
}

/** O aviso que cabe no dia de atraso (o maior dos dias já alcançados), ou null. */
export function avisoDoDia(dias: number | null | undefined): (typeof DIAS_DOS_AVISOS)[number] | null {
  if (dias === null || dias === undefined || dias < 1 || dias > TOLERANCIA_DIAS) return null;
  let devido: (typeof DIAS_DOS_AVISOS)[number] | null = null;
  for (const d of DIAS_DOS_AVISOS) if (d <= dias) devido = d;
  return devido;
}
