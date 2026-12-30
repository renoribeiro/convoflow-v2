import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { QUERY_KEYS } from '@/lib/queryClient';
import { UserRole } from '@/types/userHierarchy';
import { mensagemDaEdgeFunction } from '@/lib/edgeFunctionError';
import { logger } from '@/lib/logger';

type Action =
  | 'create'
  | 'update'
  | 'suspend'
  | 'reactivate'
  | 'reset_password'
  | 'soft_delete'
  | 'transfer';

interface ManageUserPayload {
  action: Action;
  // create
  email?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  role?: UserRole;
  tenantId?: string | null;
  parentId?: string | null;
  affiliateId?: string | null;
  redirectTo?: string;
  /**
   * Nome da Conta a criar junto com um GERENTE. Gerente e dono de uma Conta,
   * nao funcionario de uma Loja -- sem isto o manage-user recusa o convite com
   * "Informe o nome da Conta do gerente." (o modal nunca mandava este campo).
   */
  newTenantName?: string;
  // target-bound
  targetProfileId?: string;
  patch?: Record<string, unknown>;
  newParentId?: string;
}

async function invokeManageUser(
  payload: ManageUserPayload,
  opcoes: { soDoServidor?: boolean; fallback?: string } = {},
) {
  const { data, error } = await supabase.functions.invoke('manage-user', {
    body: payload,
  });
  // O erro do servidor vem no corpo do Response, nao na `message` do erro do
  // supabase-js -- sem abrir o corpo, todo 4xx/5xx vira "non-2xx status code"
  // e a frase em pt-BR que explica o problema e jogada fora.
  if (error) {
    if (opcoes.soDoServidor) {
      logger.warn('[manage-user] chamada falhou', { action: payload.action, message: error.message });
    }
    throw new Error(
      await mensagemDaEdgeFunction(error, opcoes.fallback ?? 'Não foi possível concluir a ação.', {
        soDoServidor: opcoes.soDoServidor,
      }),
    );
  }
  if (data && typeof data === 'object' && 'error' in data) {
    throw new Error((data as { error: { message?: string } }).error?.message ?? 'Erro desconhecido');
  }
  return data;
}

function invalidateUserLists(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: [QUERY_KEYS.USERS] });
  qc.invalidateQueries({ queryKey: [QUERY_KEYS.TEAM] });
  qc.invalidateQueries({ queryKey: [QUERY_KEYS.USER_DETAILS] });
  // Convidar, suspender, reativar e excluir mudam as vagas de atendente.
  qc.invalidateQueries({ queryKey: [QUERY_KEYS.ATTENDANT_SEATS] });
}

export function useInviteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: Omit<ManageUserPayload, 'action'>) =>
      invokeManageUser({ ...payload, action: 'create' }),
    onSuccess: () => {
      toast.success('Convite enviado por email.');
      invalidateUserLists(qc);
    },
    onError: (err: Error) => toast.error(`Falha ao convidar: ${err.message}`),
  });
}

export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { targetProfileId: string; patch: Record<string, unknown> }) =>
      invokeManageUser({ ...payload, action: 'update' }),
    onSuccess: () => {
      toast.success('Usuário atualizado.');
      invalidateUserLists(qc);
    },
    onError: (err: Error) => toast.error(`Falha ao atualizar: ${err.message}`),
  });
}

export function useSuspendUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (targetProfileId: string) =>
      invokeManageUser({ targetProfileId, action: 'suspend' }),
    onSuccess: () => {
      toast.success('Usuário suspenso (descendentes também).');
      invalidateUserLists(qc);
    },
    onError: (err: Error) => toast.error(`Falha ao suspender: ${err.message}`),
  });
}

export function useReactivateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (targetProfileId: string) =>
      invokeManageUser({ targetProfileId, action: 'reactivate' }),
    onSuccess: () => {
      toast.success('Usuário reativado.');
      invalidateUserLists(qc);
    },
    onError: (err: Error) => toast.error(`Falha ao reativar: ${err.message}`),
  });
}

export function useSoftDeleteUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (targetProfileId: string) =>
      invokeManageUser({ targetProfileId, action: 'soft_delete' }),
    onSuccess: () => {
      toast.success('Usuário excluído. Quem estava abaixo dele na equipe foi suspenso.');
      invalidateUserLists(qc);
    },
    onError: (err: Error) => toast.error(`Falha ao excluir: ${err.message}`),
  });
}

/**
 * Cancelar um convite pendente. É a mesma exclusão do servidor (soft_delete);
 * só a frase muda, porque para quem olha a Equipe isto é "desfazer o convite"
 * — e o convite pendente ocupa uma vaga de atendente até ser cancelado.
 */
export function useCancelInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (targetProfileId: string) =>
      invokeManageUser({ targetProfileId, action: 'soft_delete' }),
    onSuccess: () => {
      toast.success('Convite cancelado. A vaga ficou livre.');
      invalidateUserLists(qc);
    },
    onError: (err: Error) => toast.error(`Falha ao cancelar o convite: ${err.message}`),
  });
}

export function useResetUserPassword() {
  return useMutation({
    mutationFn: (targetProfileId: string) =>
      invokeManageUser(
        {
          targetProfileId,
          action: 'reset_password',
          redirectTo: `${window.location.origin}/definir-senha`,
        },
        // Só a frase do servidor (pt-BR); erro de rede vira a frase fixa.
        { soDoServidor: true, fallback: 'Tente de novo em alguns minutos.' },
      ),
    onSuccess: () => {
      toast.success('Email de nova senha enviado.');
    },
    // A mensagem vem do manage-user, já em português (nunca o texto do Supabase).
    onError: (err: Error) => toast.error(`Não foi possível enviar o email de nova senha: ${err.message}`),
  });
}

export function useTransferUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { targetProfileId: string; newParentId: string }) =>
      invokeManageUser({ ...payload, action: 'transfer' }),
    onSuccess: () => {
      toast.success('Usuário transferido para novo responsável.');
      invalidateUserLists(qc);
    },
    onError: (err: Error) => toast.error(`Falha ao transferir: ${err.message}`),
  });
}
