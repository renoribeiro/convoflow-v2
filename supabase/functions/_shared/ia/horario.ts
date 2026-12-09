// O relógio do Agente de IA: se ele responde agora, e quando a equipe volta.
// O horário da Loja é o de Configurações › Horário de atendimento
// (tenants.settings.business_hours), o mesmo do chatbot (isOutOfHours).
// Arquivo puro.

import { isOutOfHours } from '../chatbot-engine.ts';

interface Faixa {
  start?: string;
  end?: string;
}
export interface HorarioDaLoja {
  timezone?: string;
  schedule?: Record<string, Faixa | null>;
}

const FUSO = 'America/Sao_Paulo';
const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const CURTO: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const minutos = (hhmm: unknown): number | null => {
  const m = typeof hhmm === 'string' ? /^(\d{1,2}):(\d{2})/.exec(hhmm) : null;
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Dia da semana (0 = domingo) e minuto do dia no fuso da Loja. */
export function agoraNaLoja(agora: Date, fuso = FUSO): { dia: number; minuto: number } {
  const partes = new Intl.DateTimeFormat('en-US', { timeZone: fuso, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(agora);
  const p = (t: string) => partes.find((x) => x.type === t)?.value ?? '0';
  return { dia: CURTO[p('weekday')] ?? 0, minuto: Number(p('hour')) * 60 + Number(p('minute')) };
}

const lojaFechada = (loja: HorarioDaLoja | null | undefined, agora: Date): boolean =>
  isOutOfHours(loja ? { business_hours: loja } : null, null, agora);

/** O agente responde nesta hora? Horário estragado no banco = não responde. */
export function dentroDoHorarioDoAgente(horario: unknown, loja: HorarioDaLoja | null | undefined, agora: Date): boolean {
  const h = (horario && typeof horario === 'object' ? horario : {}) as { modo?: string; dias?: unknown; inicio?: string; fim?: string };
  switch (h.modo ?? 'sempre') {
    case 'sempre':
      return true;
    case 'fora_do_horario':
      return lojaFechada(loja, agora);
    case 'dentro_do_horario':
      return !lojaFechada(loja, agora);
    case 'personalizado': {
      const { dia, minuto } = agoraNaLoja(agora, loja?.timezone || FUSO);
      const inicio = minutos(h.inicio);
      const fim = minutos(h.fim);
      return Array.isArray(h.dias) && h.dias.includes(dia) && inicio !== null && fim !== null && minuto >= inicio && minuto < fim;
    }
    default:
      return false;
  }
}

/**
 * "Nossa equipe volta amanhã, às 9:00." quando a Loja está fechada. null com a
 * Loja aberta ou sem horário salvo (nunca promete um horário que ninguém
 * escreveu).
 */
export function quandoAEquipeVolta(loja: HorarioDaLoja | null | undefined, agora: Date): string | null {
  const grade = loja?.schedule;
  if (!grade || typeof grade !== 'object') return null;
  const { dia, minuto } = agoraNaLoja(agora, loja?.timezone || FUSO);
  const faixa = (d: number) => {
    const f = grade[String(d)];
    const inicio = minutos(f?.start);
    const fim = minutos(f?.end);
    return inicio !== null && fim !== null && fim > inicio ? { inicio, fim } : null;
  };
  const hoje = faixa(dia);
  if (hoje && minuto >= hoje.inicio && minuto < hoje.fim) return null;
  for (let i = 0; i <= 7; i++) {
    const d = (dia + i) % 7;
    const f = faixa(d);
    if (!f || (i === 0 && minuto >= f.inicio)) continue;
    const hora = `${Math.floor(f.inicio / 60)}:${String(f.inicio % 60).padStart(2, '0')}`;
    const quando = i === 0 ? 'hoje' : i === 1 ? 'amanhã' : d === 0 || d === 6 ? `no ${DIAS[d]}` : `na ${DIAS[d]}`;
    return `Nossa equipe volta ${quando}, às ${hora}.`;
  }
  return null;
}
