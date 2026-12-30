/**
 * Os Agentes de IA estão liberados para esta pessoa (ou para esta Loja)?
 *
 * Duas chaves, e as duas valem (docs/RUNBOOK_agentes_ia.md):
 *   1. AGENTES_IA_LIGADO (src/lib/agentesIa/chave.ts): desligada, ninguém vê,
 *      nem o superadmin, e o banco nem é consultado;
 *   2. a Loja liberada em agentes_ia_lojas, que só o banco lê
 *      (agentes_ia_liberado). O superadmin passa sempre.
 *
 * Só a resposta `true` libera: erro, demora ou qualquer outro valor esconde.
 * Isto é interface; quem protege o dado é o banco (agentes_ia_alcance nas
 * políticas das tabelas).
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useRole } from '@/contexts/TenantContext';
import { useTemSessao } from '@/contexts/AuthContext';
import { AGENTES_IA_LIGADO } from '@/lib/agentesIa/chave';

export const CHAVE_DA_LIBERACAO = 'agentes-ia-liberado';

export interface LiberacaoDosAgentes {
  liberado: boolean;
  carregando: boolean;
  falhou?: boolean;
  tentarDeNovo?: () => void;
  tentando?: boolean;
}

export function useAgentesIaLiberado(tenantId: string | null | undefined): LiberacaoDosAgentes {
  const papel = useRole();
  const ehSuperadmin = papel === 'superadmin';
  // Sem sessão (logo depois do Sair) não pergunta: o banco recusaria (item 7).
  const temSessao = useTemSessao();
  const consultar = AGENTES_IA_LIGADO && temSessao && papel !== null && !ehSuperadmin && !!tenantId;

  const q = useQuery({
    queryKey: [CHAVE_DA_LIBERACAO, tenantId],
    enabled: consultar,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('agentes_ia_liberado', { p_tenant: tenantId as string });
      if (error) throw error;
      return data === true;
    },
  });

  if (!AGENTES_IA_LIGADO) return { liberado: false, carregando: false };
  if (ehSuperadmin) return { liberado: true, carregando: false };
  if (!consultar) return { liberado: false, carregando: papel === null };
  // Leitura que falhou não vira "Ainda não disponível nesta Loja" (lote E do checkup).
  return {
    liberado: q.data === true,
    carregando: q.isLoading,
    falhou: q.isError && q.data === undefined,
    tentarDeNovo: () => void q.refetch(),
    tentando: q.isError && q.isFetching,
  };
}
