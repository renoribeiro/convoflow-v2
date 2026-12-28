/**
 * Estatísticas de automação agregadas por fluxo, em UMA query (execuções do
 * tenant nos últimos 30 dias, no máximo 5000 linhas; "Com erros" olha só os
 * últimos 7 dias). Usado pela lista e pelo cabeçalho do construtor. Se a leitura
 * falhar, `falhou` liga e a tela mostra "—" no lugar dos números, nunca 0
 * (lote E do checkup 2026-12).
 */
import { useMemo } from 'react';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery';

export interface FlowStat {
  executions: number;
  completed: number;
  failed: number;
  /** Falhas dos últimos 7 dias: é o que acende o selo "Com erros". */
  failedRecent: number;
  running: number;
  successRate: number;
  lastRun: string | null;
}

export const JANELA_DE_ESTATISTICAS_DIAS = 30;
export const JANELA_DE_ERROS_DIAS = 7;
const LIMITE_DE_LINHAS = 5000;
const DIA_MS = 86_400_000;

const EMPTY: FlowStat = { executions: 0, completed: 0, failed: 0, failedRecent: 0, running: 0, successRate: 0, lastRun: null };

export function agregarExecucoes(
  rows: { flow_id: string; status: string; started_at: string }[],
  agora: Date = new Date(),
): Map<string, FlowStat> {
  const corteDeErro = agora.getTime() - JANELA_DE_ERROS_DIAS * DIA_MS;
  const map = new Map<string, FlowStat>();
  for (const r of rows) {
    if (!r.flow_id) continue;
    const cur = map.get(r.flow_id) ?? { ...EMPTY };
    cur.executions++;
    if (r.status === 'completed') cur.completed++;
    else if (r.status === 'failed') {
      cur.failed++;
      if (new Date(r.started_at).getTime() >= corteDeErro) cur.failedRecent++;
    } else if (r.status === 'running') cur.running++;
    if (!cur.lastRun || r.started_at > cur.lastRun) cur.lastRun = r.started_at;
    map.set(r.flow_id, cur);
  }
  map.forEach((v) => {
    v.successRate = v.executions > 0 ? Math.round((v.completed / v.executions) * 100) : 0;
  });
  return map;
}

export function useAutomationStats() {
  const desde = useMemo(() => new Date(Date.now() - JANELA_DE_ESTATISTICAS_DIAS * DIA_MS).toISOString(), []);
  const leitura = useSupabaseQuery({
    table: 'automation_executions',
    queryKey: ['automation-stats', JANELA_DE_ESTATISTICAS_DIAS],
    select: 'flow_id, status, started_at',
    filters: [{ column: 'started_at', operator: 'gte', value: desde }],
    order: { column: 'started_at', ascending: false },
    limit: LIMITE_DE_LINHAS,
    silent: true,
  });
  const rows = leitura.data ?? [];

  const byFlow = useMemo(
    () => agregarExecucoes(rows as unknown as { flow_id: string; status: string; started_at: string }[]),
    [rows],
  );

  return {
    byFlow,
    isLoading: leitura.isLoading,
    falhou: falhouSemDado(leitura),
    tentarDeNovo: () => void leitura.refetch(),
    tentando: leitura.isError && leitura.isFetching,
  };
}

/** "há 2h", "há 3 dias", "—" */
export function relativeTime(iso: string | null): string {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min}min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h}h`;
  const d = Math.floor(h / 24);
  if (d < 30) return `há ${d} dia${d > 1 ? 's' : ''}`;
  const mo = Math.floor(d / 30);
  return `há ${mo} mês${mo > 1 ? 'es' : ''}`;
}
