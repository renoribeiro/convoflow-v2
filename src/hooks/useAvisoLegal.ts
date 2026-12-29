/**
 * A faixa "Atualizamos os Termos de Uso e a Política de Privacidade".
 *
 * Quem decide se ela aparece é o banco (aviso_legal_atual, migrações
 * 20261210000001 e 20261222000001): só os cargos que cada aviso escolheu
 * (avisos_legais.cargos), ativos, só depois de o aviso ser dado, até o dia em
 * que os textos passam a valer e só para quem ainda não fechou. Desde
 * 2026-12-22 vêm TODOS os avisos em curso, do mais antigo para o mais novo; o
 * texto de cada um mora em src/lib/legal/avisoDosTermos.ts. Aqui só se
 * pergunta; erro ou carregamento não mostram nada.
 *
 * Fechar é por aviso (desde 2026-12-22): some na hora só o aviso fechado e fica
 * gravado por pessoa só para ele; o outro aviso em curso continua aberto. Se a
 * gravação falhar, o aviso continua fechado nesta visita e volta na próxima.
 */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useRole, useTenant } from '@/contexts/TenantContext';
import { logger } from '@/lib/logger';

export interface AvisoLegalNaTela {
  chave: string;
  /** "aaaa-mm-dd". */
  valeDesde: string;
}

/** Só aceita linhas inteiras e bem formadas; o resto é descartado. */
export function lerAvisosLegais(data: unknown): AvisoLegalNaTela[] {
  if (!Array.isArray(data)) return [];
  const avisos: AvisoLegalNaTela[] = [];
  for (const linha of data as Array<Record<string, unknown> | null | undefined>) {
    if (typeof linha?.chave !== 'string' || typeof linha.vale_desde !== 'string') continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(linha.vale_desde)) continue;
    if (avisos.some((a) => a.chave === linha.chave)) continue;
    avisos.push({ chave: linha.chave, valeDesde: linha.vale_desde });
  }
  return avisos;
}

/** Os cargos que podem ver alguma faixa; o banco filtra pelo aviso. */
const CARGOS_COM_FAIXA = new Set(['gerente', 'gestor', 'atendente']);

export function useAvisoLegal() {
  const role = useRole();
  const { profile } = useTenant();
  const userId = (profile?.user_id as string | undefined) ?? null;
  const queryClient = useQueryClient();
  const enabled = !!userId && CARGOS_COM_FAIXA.has(role ?? '');

  const { data } = useQuery({
    queryKey: ['aviso-legal', userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('aviso_legal_atual');
      if (error) throw error;
      return lerAvisosLegais(data);
    },
    enabled,
    staleTime: 30 * 60_000,
    retry: 1,
  });

  const avisos = enabled ? (data ?? []) : [];

  const fechar = useCallback(
    async (chaves: string[]) => {
      if (chaves.length === 0) return;
      queryClient.setQueryData<AvisoLegalNaTela[]>(['aviso-legal', userId], (antes) =>
        (antes ?? []).filter((a) => !chaves.includes(a.chave)),
      );
      for (const chave of chaves) {
        const { error } = await supabase.rpc('fechar_aviso_legal', { p_aviso: chave });
        if (error) logger.warn('[aviso-legal] não gravei o fechamento', { code: error.code });
      }
    },
    [queryClient, userId],
  );

  return { avisos, fechar };
}
