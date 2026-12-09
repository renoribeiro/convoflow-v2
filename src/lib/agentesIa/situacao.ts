/** A resposta de public.agente_ia_situacao, conferida. null = a pessoa não alcança o agente. */
export interface SituacaoDoAgente {
  ligado: boolean;
  bloqueios: string[];
}

export function lerSituacao(bruto: unknown): SituacaoDoAgente | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const o = bruto as Record<string, unknown>;
  return {
    ligado: o.ligado === true,
    bloqueios: Array.isArray(o.bloqueios) ? o.bloqueios.filter((b): b is string => typeof b === 'string') : [],
  };
}
