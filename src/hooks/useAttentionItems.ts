import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { useIsSuperAdmin, useTenant } from '@/contexts/TenantContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { motivoDoErro } from '@/lib/errors/mensagemDoErro';
import {
  ITENS_NO_PAINEL,
  TIPOS_DO_PAINEL,
  montarPainel,
  type AttentionType,
  type PainelMontado,
  type RespostaDoPainel,
} from '@/lib/dashboard/precisaDeAtencao';

export type { AttentionItem, AttentionType } from '@/lib/dashboard/precisaDeAtencao';

/**
 * "Precisa de Atenção": itens acionáveis do Dashboard, do mais antigo para o
 * mais novo. Três leituras da função `painel_precisa_de_atencao` (migração
 * 20261230000001), uma por tipo, cada uma com o seu erro:
 *
 *  1. Sem resposta de uma pessoa há mais de 2 horas: a regra do cartão
 *     "Esperando uma pessoa agora" (antes era "não lida", e conversa aberta e
 *     não respondida sumia do painel).
 *  2. Follow ups atrasados.
 *  3. Contatos parados há mais de 7 dias, fora da etapa final (antes a etapa
 *     final saía depois do limite de 15 e escondia os parados de verdade).
 *
 * O banco decide quem vê o quê (SECURITY INVOKER: o RLS de cada tabela). O que
 * a tela mostra com cada combinação de leitura está em `montarPainel`.
 *
 * O Superadmin não pede a leitura de conversas (o banco recusa de propósito) e,
 * sem Conta escolhida, não pede nada: o painel explica cada caso.
 */

export interface UseAttentionItemsResult extends PainelMontado {
  tentarDeNovo: () => void;
  tentando: boolean;
  completeFollowup: (id: string) => void;
  isCompleting: boolean;
}

const lerPainel = async (tenantId: string, tipo: AttentionType): Promise<RespostaDoPainel> => {
  const { data, error } = await (supabase as any).rpc('painel_precisa_de_atencao', {
    p_tenant_id: tenantId,
    p_tipo: tipo,
    p_limite: ITENS_NO_PAINEL,
  });
  if (error) {
    logger.error('RPC painel_precisa_de_atencao falhou', { tipo, code: error.code, message: error.message });
    throw error;
  }
  if (!data || typeof data !== 'object') throw new Error('Resposta vazia de painel_precisa_de_atencao');
  return data as RespostaDoPainel;
};

export function useAttentionItems(): UseAttentionItemsResult {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const tenantId = tenant?.id;
  const superadmin = useIsSuperAdmin();

  const consultas = useQueries({
    queries: TIPOS_DO_PAINEL.map((tipo) => ({
      queryKey: ['dashboard-attention', tipo, tenantId],
      queryFn: () => lerPainel(tenantId!, tipo),
      enabled: !!tenantId && !(superadmin && tipo === 'no_reply'),
    })),
  });

  const painel = montarPainel(
    {
      no_reply: consultas[0]!,
      overdue_followup: consultas[1]!,
      stalled_contact: consultas[2]!,
    },
    { semConta: superadmin && !tenantId, semConversas: superadmin },
  );

  const completeMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('individual_followups')
        .update({ status: 'completed', completed_at: new Date().toISOString() })
        .eq('id', id)
        .eq('tenant_id', tenantId ?? '');
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Follow up concluído!');
      queryClient.invalidateQueries({ queryKey: ['dashboard-attention'] });
    },
    onError: (err: unknown) => {
      toast.error(`Não foi possível concluir o follow up. ${motivoDoErro(err)}`);
    },
  });

  return {
    ...painel,
    tentarDeNovo: () => {
      consultas.forEach((c) => {
        if (c.isError) void c.refetch();
      });
    },
    tentando: consultas.some((c) => c.isError && c.isFetching),
    completeFollowup: (id: string) => completeMutation.mutate(id),
    isCompleting: completeMutation.isPending,
  };
}
