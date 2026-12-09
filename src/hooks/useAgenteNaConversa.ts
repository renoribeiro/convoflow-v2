/**
 * O Agente de IA nesta conversa: se ele atende aqui, se está pausado ou passou
 * a conversa para a equipe, e a sugestão que espera o clique de quem atende.
 *
 * Loja sem Agentes de IA liberados: nenhuma consulta sai daqui. Quem protege o
 * dado é o banco (políticas de agentes_ia_conversas e agentes_ia_sugestoes).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { motivoDoErro } from '@/lib/errors/mensagemDoErro';
import { useAgentesDaLoja } from './useAgentesIa';
import { useAgentesIaLiberado } from './useAgentesIaLiberado';

export type EstadoDoAgente = Pick<Tables<'agentes_ia_conversas'>, 'estado' | 'motivo' | 'resumo' | 'pausado'>;
export type SugestaoDoAgente = Pick<Tables<'agentes_ia_sugestoes'>, 'id' | 'texto' | 'tipo'>;

const INTERVALO_MS = 10_000;
const chave = (conversationId: string | null | undefined) => ['agentes-ia-na-conversa', conversationId] as const;

interface Alvo {
  conversationId: string | null | undefined;
  /** A Loja da conversa. */
  tenantId: string | null | undefined;
  /** O número por onde a resposta sai. */
  instanceId: string | null | undefined;
}

export function useAgenteNaConversa({ conversationId, tenantId, instanceId }: Alvo) {
  const qc = useQueryClient();
  const { liberado } = useAgentesIaLiberado(tenantId);
  const ativo = liberado && !!conversationId && !!tenantId;

  const agentes = useAgentesDaLoja(tenantId, ativo);
  const leitura = useQuery({
    queryKey: chave(conversationId),
    enabled: ativo,
    refetchInterval: INTERVALO_MS,
    staleTime: 0,
    queryFn: async (): Promise<{ estado: EstadoDoAgente | null; sugestao: SugestaoDoAgente | null }> => {
      const [estado, sugestao] = await Promise.all([
        supabase
          .from('agentes_ia_conversas')
          .select('estado, motivo, resumo, pausado')
          .eq('conversation_id', conversationId as string)
          .maybeSingle(),
        supabase
          .from('agentes_ia_sugestoes')
          .select('id, texto, tipo')
          .eq('conversation_id', conversationId as string)
          .eq('estado', 'pendente')
          .maybeSingle(),
      ]);
      if (estado.error) throw estado.error;
      if (sugestao.error) throw sugestao.error;
      return { estado: estado.data, sugestao: sugestao.data };
    },
  });
  const atualizar = () => qc.invalidateQueries({ queryKey: chave(conversationId) });

  const pausar = useMutation({
    mutationFn: async (parar: boolean) => {
      const { error } = await supabase.rpc('agente_ia_pausar', { p_conversa: conversationId as string, p_pausar: parar });
      if (error) throw error;
      return parar;
    },
    onSuccess: (parar) => {
      toast.success(parar ? 'Agente pausado nesta conversa.' : 'O agente volta a atender na próxima mensagem do cliente.');
      atualizar();
    },
    onError: (e) => toast.error('Não foi possível mudar o agente', { description: motivoDoErro(e) }),
  });

  const atendeAqui = (agentes.data ?? []).some((a) => a.ligado && !!instanceId && (a.instancias ?? []).includes(instanceId));
  const estado = leitura.data?.estado ?? null;
  const sugestao = leitura.data?.sugestao ?? null;

  return {
    /** Nada do agente aparece quando ele não atende aqui nem deixou nada pendente. */
    visivel: ativo && (atendeAqui || !!sugestao),
    estado,
    sugestao,
    pausar,
    atualizar,
  };
}

/**
 * Marca a sugestão antes de enviar: só quem conseguir marcar envia, então dois
 * cliques (ou duas pessoas) nunca mandam a mesma resposta duas vezes.
 */
export async function decidirSugestao(id: string, estado: 'enviada' | 'descartada'): Promise<boolean> {
  const { data, error } = await supabase
    .from('agentes_ia_sugestoes')
    .update({ estado })
    .eq('id', id)
    .eq('estado', 'pendente')
    .select('id');
  if (error) throw error;
  return (data ?? []).length > 0;
}
