import { useSupabaseQuery, useSupabaseCount } from './useSupabaseQuery';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useTenant } from '@/contexts/TenantContext';
import { diaEmBrasilia, diaIso, inicioDoDiaEmBrasilia, rotuloDiaCurto, somarDias } from '@/lib/datas/brasilia';
import { variacaoPct } from '@/lib/dashboard/variacao';
import type { UsePeriodFilterResult } from './usePeriodFilter';
import {
  sumCounts,
  useLojaConversationCounts,
  useLojaMessageCounts,
} from './useLojaStats';

/**
 * KPIs do Dashboard — versão "CRM" com valor principal, variação vs. período
 * anterior e sparkline de 7 dias por métrica.
 *
 * Os números de CONTATOS continuam vindo das queries leves de sempre
 * (useSupabaseCount / useSupabaseQuery com `silent`). Os de CONVERSAS e
 * MENSAGENS passaram a vir das funções `loja_*` (useLojaStats) desde a
 * migração 20260914000001: quando uma Loja restringe o que um atendente vê,
 * o RLS de `messages`/`conversations` devolve só o que é dele — e o Dashboard,
 * por decisão de produto, continua mostrando a Loja inteira. As funções
 * devolvem só contagens por balde; a matemática aqui é a mesma de antes, só
 * que feita no banco em vez de sobre linhas baixadas.
 *
 * O tempo de resposta SAIU daqui (2026-09-21): o cartão único de "Tempo Médio
 * de Resposta" misturava bot e pessoa (loja_response_time não distinguia) e
 * usava média. Agora são dois números, em mediana, em `useAttendanceMetrics`.
 *
 * As sparklines são SEMPRE dos últimos 7 dias (mini-tendência), independente do
 * período — por isso suas queries usam janelas normalizadas por dia (estáveis
 * dentro do mesmo dia, sem refetch em loop).
 */

export interface KpiMetric {
  value: number;
  /** Valor no período anterior (null quando a comparação não se aplica). */
  previousValue: number | null;
  /** Variação percentual assinada vs. período anterior (null = sem comparação). */
  deltaPct: number | null;
  /** Série de 7 pontos para o mini-gráfico. */
  sparkline: SparkPoint[];
  loading: boolean;
  /**
   * A leitura do número principal falhou e não há leitura boa anterior: o
   * cartão mostra o erro, nunca 0 (checkup 2026-12, lote D).
   */
  falhou: boolean;
  /** Lê de novo o que falhou neste cartão. */
  tentarDeNovo: () => void;
  tentando: boolean;
}

export interface SparkPoint {
  date: string;
  value: number;
}

export interface DashboardKpis {
  activeConversations: KpiMetric;
  newContacts: KpiMetric;
  conversionRate: KpiMetric;
  messagesSent: KpiMetric;
}

type FunnelStageRow = { id: string; order: number; is_final: boolean | null };

const SPARK_DAYS = 7;

const deltaPct = variacaoPct;

/** Os 7 dias da sparkline (dias de Brasília), em ordem, com a chave AAAA-MM-DD de cada um. */
function sparkDays(): Array<{ key: string; label: string }> {
  const hoje = diaEmBrasilia(new Date());
  const days: Array<{ key: string; label: string }> = [];
  for (let i = SPARK_DAYS - 1; i >= 0; i--) {
    const key = diaIso(somarDias(hoje, -i));
    days.push({ key, label: rotuloDiaCurto(key) });
  }
  return days;
}

/** O dia de Brasília de um instante, como chave AAAA-MM-DD. */
const chaveDoDia = (instante: string): string => diaIso(diaEmBrasilia(new Date(instante)));

/** Buckets diários (últimos `days` dias) por contagem de linhas. */
function dailyCountSpark(rows: Array<Record<string, any>>, dateField: string): SparkPoint[] {
  const buckets = new Map<string, number>();
  for (const d of sparkDays()) buckets.set(d.key, 0);
  for (const r of rows) {
    const raw = r[dateField];
    if (!raw) continue;
    const key = chaveDoDia(raw);
    if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + 1);
  }
  return Array.from(buckets.entries()).map(([date, value]) => ({
    date: rotuloDiaCurto(date),
    value,
  }));
}

/**
 * Mesma sparkline, mas a partir de linhas JÁ agregadas por dia pelo banco
 * (`bucket` = meia-noite de Brasília do dia, `n` = contagem). Dias sem linha valem 0.
 */
function dailyBucketSpark(rows: Array<{ bucket: string | null; n: number }>): SparkPoint[] {
  const buckets = new Map<string, number>();
  for (const d of sparkDays()) buckets.set(d.key, 0);
  for (const r of rows) {
    if (!r.bucket) continue;
    const key = chaveDoDia(r.bucket);
    if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + r.n);
  }
  return Array.from(buckets.entries()).map(([date, value]) => ({
    date: rotuloDiaCurto(date),
    value,
  }));
}

/** Uma leitura do TanStack Query, só o que os cartões usam. */
type Leitura = { isError: boolean; data: unknown; isFetching: boolean; refetch: () => unknown };

/**
 * Estado de erro de um cartão: `principais` são as leituras sem as quais o
 * número não existe; `extras` (período anterior, sparkline) só tiram a seta e
 * o mini gráfico quando falham.
 */
function erroDoCartao(principais: Leitura[], extras: Leitura[]) {
  const todas = [...principais, ...extras];
  return {
    falhou: principais.some(falhouSemDado),
    extrasFalharam: extras.some(falhouSemDado),
    tentarDeNovo: () => {
      todas.forEach((q) => {
        if (q.isError) void q.refetch();
      });
    },
    tentando: todas.some((q) => q.isError && q.isFetching),
  };
}

export function useDashboardKpis(period: UsePeriodFilterResult): DashboardKpis {
  const { tenant } = useTenant();
  const enabled = !!tenant?.id;

  const { startISO, endISO, prevStartISO, prevEndISO } = period;
  const spark7dISO = inicioDoDiaEmBrasilia(somarDias(diaEmBrasilia(new Date()), -(SPARK_DAYS - 1))).toISOString();

  // ===== Conversas Ativas (snapshot) + variação por conversas criadas =====
  const convAllQ = useLojaConversationCounts({ enabled, keySuffix: ['snapshot'] });
  const convAll = convAllQ.data ?? [];
  const activeConversations = sumCounts(convAll, (r) => !r.is_archived);
  const convPeriodQ = useLojaConversationCounts({ from: startISO, to: endISO, enabled, keySuffix: ['period'] });
  const convPrevQ = useLojaConversationCounts({ from: prevStartISO, to: prevEndISO, enabled, keySuffix: ['prev'] });
  const convCreatedPeriod = sumCounts(convPeriodQ.data ?? []);
  const convCreatedPrev = sumCounts(convPrevQ.data ?? []);
  const convSparkQ = useLojaConversationCounts({ from: spark7dISO, bucket: 'day', enabled, keySuffix: ['spark'] });

  // ===== Novos Contatos (período) =====
  // Contato criado por mensagem que a Loja mandou do celular só conta quando a
  // pessoa escreve (aguarda_cliente; o created_at vira a primeira mensagem dela).
  const contactsPeriodQ = useSupabaseCount(
    'contacts',
    [
      { column: 'aguarda_cliente', operator: 'eq', value: false },
      { column: 'created_at', operator: 'gte', value: startISO },
      { column: 'created_at', operator: 'lte', value: endISO },
    ],
    { silent: true, enabled },
  );
  const contactsPeriod = contactsPeriodQ.data ?? 0;
  const contactsPrevQ = useSupabaseCount(
    'contacts',
    [
      { column: 'aguarda_cliente', operator: 'eq', value: false },
      { column: 'created_at', operator: 'gte', value: prevStartISO },
      { column: 'created_at', operator: 'lte', value: prevEndISO },
    ],
    { silent: true, enabled },
  );
  const contactsPrev = contactsPrevQ.data ?? 0;
  const contactsSparkQ = useSupabaseQuery({
    table: 'contacts',
    queryKey: ['dashboard-charts', 'contacts-spark'],
    select: 'created_at',
    filters: [
      { column: 'aguarda_cliente', operator: 'eq', value: false },
      { column: 'created_at', operator: 'gte', value: spark7dISO },
    ],
    limit: 5000,
    enabled,
    silent: true,
  });

  // ===== Taxa de Conversão (snapshot) =====
  const stagesQ = useSupabaseQuery({
    table: 'funnel_stages',
    queryKey: ['dashboard-metrics', 'funnel-stages-kpi'],
    select: 'id, order, is_final',
    enabled,
    silent: true,
  });
  const stages = (stagesQ.data ?? []) as unknown as FunnelStageRow[];
  const flagged = stages.filter((s) => s.is_final);
  const maxOrder = stages.length > 0 ? Math.max(...stages.map((s) => s.order)) : -1;
  const finalStageIds = (flagged.length > 0 ? flagged : stages.filter((s) => s.order === maxOrder)).map(
    (s) => s.id,
  );

  const convertedQ = useSupabaseCount(
    'contacts',
    [{ column: 'current_stage_id', operator: 'in', value: finalStageIds }],
    { silent: true, enabled: enabled && finalStageIds.length > 0 },
  );
  const convertedCount = convertedQ.data ?? 0;
  const totalContactsQ = useSupabaseCount('contacts', [], { silent: true, enabled });
  const totalContacts = totalContactsQ.data ?? 0;
  const conversionRateValue = totalContacts > 0 ? (convertedCount / totalContacts) * 100 : 0;

  // Variação da conversão: contatos que ENTRARAM em estágio final no período.
  const convertedPeriodQ = useSupabaseCount(
    'contacts',
    [
      { column: 'current_stage_id', operator: 'in', value: finalStageIds },
      { column: 'stage_entered_at', operator: 'gte', value: startISO },
      { column: 'stage_entered_at', operator: 'lte', value: endISO },
    ],
    { silent: true, enabled: enabled && finalStageIds.length > 0 },
  );
  const convertedPrevQ = useSupabaseCount(
    'contacts',
    [
      { column: 'current_stage_id', operator: 'in', value: finalStageIds },
      { column: 'stage_entered_at', operator: 'gte', value: prevStartISO },
      { column: 'stage_entered_at', operator: 'lte', value: prevEndISO },
    ],
    { silent: true, enabled: enabled && finalStageIds.length > 0 },
  );
  const convertedPeriod = convertedPeriodQ.data ?? 0;
  const convertedPrev = convertedPrevQ.data ?? 0;
  const convSparkContactsQ = useSupabaseQuery({
    table: 'contacts',
    queryKey: ['dashboard-charts', 'conversion-spark'],
    select: 'stage_entered_at',
    filters: [
      { column: 'current_stage_id', operator: 'in', value: finalStageIds },
      { column: 'stage_entered_at', operator: 'gte', value: spark7dISO },
    ],
    limit: 5000,
    enabled: enabled && finalStageIds.length > 0,
    silent: true,
  });

  // ===== Mensagens Enviadas (outbound no período) =====
  const msgsPeriodQ = useLojaMessageCounts({ from: startISO, to: endISO, enabled, keySuffix: ['period'] });
  const msgsPrevQ = useLojaMessageCounts({ from: prevStartISO, to: prevEndISO, enabled, keySuffix: ['prev'] });
  const sentPeriod = sumCounts(msgsPeriodQ.data ?? [], (r) => r.direction === 'outbound');
  const sentPrev = sumCounts(msgsPrevQ.data ?? [], (r) => r.direction === 'outbound');
  // Últimos 7 dias, por dia: sparkline de enviadas.
  const msgs7dQ = useLojaMessageCounts({ from: spark7dISO, bucket: 'day', enabled, keySuffix: ['spark'] });
  const sentSparkRows = (msgs7dQ.data ?? []).filter((r) => r.direction === 'outbound');

  // ===== Erros: um cartão com leitura falha nunca mostra 0 =====
  const erroAtivas = erroDoCartao([convAllQ], [convPeriodQ, convPrevQ, convSparkQ]);
  const erroContatos = erroDoCartao([contactsPeriodQ], [contactsPrevQ, contactsSparkQ]);
  const erroConversao = erroDoCartao(
    [stagesQ, convertedQ, totalContactsQ],
    [convertedPeriodQ, convertedPrevQ, convSparkContactsQ],
  );
  const erroEnviadas = erroDoCartao([msgsPeriodQ], [msgsPrevQ, msgs7dQ]);

  const montar = (
    erro: ReturnType<typeof erroDoCartao>,
    m: Omit<KpiMetric, 'falhou' | 'tentarDeNovo' | 'tentando'>,
  ): KpiMetric => ({
    ...m,
    // Sem o período anterior ou a série de 7 dias, não há seta nem mini gráfico
    // (seria comparar com 0 ou desenhar uma linha de zeros que não existe).
    previousValue: erro.extrasFalharam ? null : m.previousValue,
    deltaPct: erro.extrasFalharam ? null : m.deltaPct,
    sparkline: erro.extrasFalharam ? [] : m.sparkline,
    falhou: erro.falhou,
    tentarDeNovo: erro.tentarDeNovo,
    tentando: erro.tentando,
  });

  return {
    activeConversations: montar(erroAtivas, {
      value: activeConversations,
      previousValue: convCreatedPrev,
      deltaPct: deltaPct(convCreatedPeriod, convCreatedPrev),
      sparkline: dailyBucketSpark(convSparkQ.data ?? []),
      loading: convAllQ.isLoading,
    }),
    newContacts: montar(erroContatos, {
      value: contactsPeriod,
      previousValue: contactsPrev,
      deltaPct: deltaPct(contactsPeriod, contactsPrev),
      sparkline: dailyCountSpark((contactsSparkQ.data ?? []) as any[], 'created_at'),
      loading: contactsPeriodQ.isLoading,
    }),
    conversionRate: montar(erroConversao, {
      value: conversionRateValue,
      previousValue: convertedPrev,
      deltaPct: deltaPct(convertedPeriod, convertedPrev),
      sparkline: dailyCountSpark((convSparkContactsQ.data ?? []) as any[], 'stage_entered_at'),
      loading: stagesQ.isLoading || convertedQ.isLoading || totalContactsQ.isLoading,
    }),
    messagesSent: montar(erroEnviadas, {
      value: sentPeriod,
      previousValue: sentPrev,
      deltaPct: deltaPct(sentPeriod, sentPrev),
      sparkline: dailyBucketSpark(sentSparkRows),
      loading: msgsPeriodQ.isLoading,
    }),
  };
}
