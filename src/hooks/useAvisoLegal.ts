/**
 * A faixa "Atualizamos os Termos de Uso e a Política de Privacidade".
 *
 * Quem decide se ela aparece é o banco (aviso_legal_atual, 20261210000001):
 * só Gerente e Gestor ativos, só depois de o aviso ser dado, até o dia em que
 * os textos passam a valer e só para quem ainda não fechou. Aqui só se
 * pergunta; erro ou carregamento não mostram nada.
 *
 * Fechar some na hora e fica gravado por pessoa. Se a gravação falhar, a faixa
 * continua fechada nesta visita e volta na próxima.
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

/** Só aceita uma linha inteira e bem formada: qualquer outra coisa é "sem aviso". */
export function lerAvisoLegal(data: unknown): AvisoLegalNaTela | null {
  const linha = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
  if (typeof linha?.chave !== 'string' || typeof linha.vale_desde !== 'string') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(linha.vale_desde)) return null;
  return { chave: linha.chave, valeDesde: linha.vale_desde };
}

export function useAvisoLegal() {
  const role = useRole();
  const { profile } = useTenant();
  const userId = (profile?.user_id as string | undefined) ?? null;
  const queryClient = useQueryClient();
  const enabled = !!userId && (role === 'gerente' || role === 'gestor');

  const { data } = useQuery({
    queryKey: ['aviso-legal', userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('aviso_legal_atual');
      if (error) throw error;
      return lerAvisoLegal(data);
    },
    enabled,
    staleTime: 30 * 60_000,
    retry: 1,
  });

  const aviso = enabled ? (data ?? null) : null;
  const chave = aviso?.chave ?? null;

  const fechar = useCallback(async () => {
    if (!chave) return;
    queryClient.setQueryData(['aviso-legal', userId], null);
    const { error } = await supabase.rpc('fechar_aviso_legal', { p_aviso: chave });
    if (error) logger.warn('[aviso-legal] não gravei o fechamento', { code: error.code });
  }, [chave, queryClient, userId]);

  return { aviso, fechar };
}
