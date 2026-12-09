// O dia e a hora da Loja, no fuso dela. Arquivo puro, sem import de nada.

export const FUSO_PADRAO = 'America/Sao_Paulo';
const CURTO: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** Dia da semana (0 = domingo) e minuto do dia no fuso da Loja. */
export function agoraNaLoja(agora: Date, fuso = FUSO_PADRAO): { dia: number; minuto: number } {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(agora);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? '0';
  return { dia: CURTO[p('weekday')] ?? 0, minuto: Number(p('hour')) * 60 + Number(p('minute')) };
}
