import { useTenant } from '@/contexts/TenantContext';
import type { UsePeriodFilterResult } from './usePeriodFilter';
import { useLojaConversationMetrics } from './useLojaStats';
import { buildAttendanceCards, type AttendanceCardModel } from '@/lib/dashboard/attendanceMetrics';
import { falhouSemDado } from '@/lib/query/estadoDaLista';

/**
 * Os cartões de atendimento do Dashboard (seção "Atendimento"), a partir de
 * `loja_conversation_metrics` — duas chamadas: o período escolhido e o
 * anterior, para a variação das duas medianas. Loja inteira, como os outros
 * números do Dashboard (ver useLojaStats).
 */
export interface UseAttendanceMetricsResult {
  cards: AttendanceCardModel[];
  isLoading: boolean;
  /** True quando a RPC respondeu vazio: chamador fora do alcance. */
  unavailable: boolean;
  /**
   * A leitura do período falhou sem leitura boa anterior: a seção mostra o
   * erro, nunca "—" ou 0 como se fosse número (checkup 2026-12, lote D).
   * Se só o período anterior falhar, os cartões saem sem a variação.
   */
  falhou: boolean;
  tentarDeNovo: () => void;
  tentando: boolean;
}

export function useAttendanceMetrics(period: UsePeriodFilterResult): UseAttendanceMetricsResult {
  const { tenant } = useTenant();
  const enabled = !!tenant?.id;
  const { startISO, endISO, prevStartISO, prevEndISO } = period;

  const current = useLojaConversationMetrics({ from: startISO, to: endISO, enabled, keySuffix: ['period'] });
  const previous = useLojaConversationMetrics({ from: prevStartISO, to: prevEndISO, enabled, keySuffix: ['prev'] });
  const falhou = falhouSemDado(current);

  return {
    cards: buildAttendanceCards(current.data, previous.data),
    isLoading: current.isLoading,
    unavailable: !current.isLoading && !falhou && current.data === null,
    falhou,
    tentarDeNovo: () => {
      if (current.isError) void current.refetch();
      if (previous.isError) void previous.refetch();
    },
    tentando: (current.isError && current.isFetching) || (previous.isError && previous.isFetching),
  };
}
