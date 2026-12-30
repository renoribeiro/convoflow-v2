import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useTenant } from '@/contexts/TenantContext';
import { colunasPadrao } from '@/lib/db/colunasFechadas';
import {
  CODIGO_CONTA_SEM_ACESSO,
  CODIGO_LIMITE_DO_TESTE,
  CODIGO_SEM_LINHA,
  motivoDoErro,
  tituloDoErro,
} from '@/lib/errors/mensagemDoErro';
import { logger } from '@/lib/logger';
import type { Database } from '@/integrations/supabase/types';

// O nome da tabela chega como texto: o tipo de cada linha é de quem chama.
type NomeDeTabela = keyof Database['public']['Tables'];

interface UseSupabaseMutationOptions {
  table: string;
  operation: 'insert' | 'update' | 'delete' | 'upsert';
  invalidateQueries?: string[][];
  successMessage?: string;
  errorMessage?: string;
  /**
   * Só para `delete`: a frase quando nenhuma linha foi apagada (a regra de
   * acesso escondeu a linha, ou ela já tinha saído). Sem ela vale a frase
   * neutra SEM_LINHA_PADRAO. Nunca aparece "excluído" nesse caso.
   */
  semLinhaMessage?: string;
  /**
   * Frase para um código do banco que tem resposta certa, por exemplo
   * `{ '23503': '...' }` para o contato que já tem mensagens (checkup
   * 2026-12, A3). Vale antes de `errorMessage`.
   */
  mensagemPorCodigo?: Record<string, string>;
  onSuccess?: (data: any, variables?: any, context?: any) => void;
  onError?: (error: any, variables?: any, context?: any) => void;
}

interface MutationFilter {
  column: string;
  operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'like' | 'ilike' | 'in' | 'is';
  value: any;
}

interface MutationOptions {
  filter?: MutationFilter;
}

/** Frase neutra de exclusão que não apagou nada (checkup C20). */
export const SEM_LINHA_PADRAO =
  'Nada foi excluído: o item já não está aqui, ou você não tem permissão para excluí-lo. Atualize a página e confira.';

export function useSupabaseMutation(options: UseSupabaseMutationOptions) {
  const { 
    table, 
    operation, 
    invalidateQueries = [], 
    successMessage,
    errorMessage,
    semLinhaMessage,
    mensagemPorCodigo,
    onSuccess,
    onError
  } = options;
  
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { tenant } = useTenant();

  return useMutation({
    mutationFn: async ({ data, options: mutationOptions }: { data: any; options?: MutationOptions }) => {
      let query;

      switch (operation) {
        case 'insert': {
          // Adicionar tenant_id automaticamente se não for a tabela profiles, tenants ou affiliates
          let insertData = data;
          if (tenant?.id && table !== 'profiles' && table !== 'tenants' && table !== 'affiliates') {
            insertData = Array.isArray(data)
              ? data.map(item => ({ ...item, tenant_id: tenant.id }))
              : { ...data, tenant_id: tenant.id };
          }
          query = supabase.from(table as NomeDeTabela).insert(insertData);
          break;
        }
        case 'update':
          // Filtros primeiro, colunas no fim: whatsapp_instances não aceita `*`
          // do navegador (src/lib/db/colunasFechadas.ts).
          query = supabase.from(table as NomeDeTabela).update(data);
          if (mutationOptions?.filter) {
            const { column, operator, value } = mutationOptions.filter;
            switch (operator) {
              case 'eq':
                query = query.eq(column, value);
                break;
              case 'neq':
                query = query.neq(column, value);
                break;
              case 'gt':
                query = query.gt(column, value);
                break;
              case 'gte':
                query = query.gte(column, value);
                break;
              case 'lt':
                query = query.lt(column, value);
                break;
              case 'lte':
                query = query.lte(column, value);
                break;
              case 'like':
                query = query.like(column, value);
                break;
              case 'ilike':
                query = query.ilike(column, value);
                break;
              case 'in':
                query = query.in(column, value);
                break;
              case 'is':
                query = query.is(column, value);
                break;
            }
          }
          query = query.select(colunasPadrao(table));
          break;
        case 'delete':
          // count: o banco diz quantas linhas apagou, sem precisar ler a
          // linha de volta (quem pode apagar e não pode ler continua igual).
          query = supabase.from(table as NomeDeTabela).delete({ count: 'exact' });
          if (mutationOptions?.filter) {
            const { column, operator, value } = mutationOptions.filter;
            switch (operator) {
              case 'eq':
                query = query.eq(column, value);
                break;
              case 'neq':
                query = query.neq(column, value);
                break;
              case 'gt':
                query = query.gt(column, value);
                break;
              case 'gte':
                query = query.gte(column, value);
                break;
              case 'lt':
                query = query.lt(column, value);
                break;
              case 'lte':
                query = query.lte(column, value);
                break;
              case 'like':
                query = query.like(column, value);
                break;
              case 'ilike':
                query = query.ilike(column, value);
                break;
              case 'in':
                query = query.in(column, value);
                break;
              case 'is':
                query = query.is(column, value);
                break;
            }
          }
          break;
        case 'upsert': {
          // Adicionar tenant_id automaticamente se não for a tabela profiles, tenants ou affiliates
          let upsertData = data;
          if (tenant?.id && table !== 'profiles' && table !== 'tenants' && table !== 'affiliates') {
            upsertData = Array.isArray(data)
              ? data.map(item => ({ ...item, tenant_id: tenant.id }))
              : { ...data, tenant_id: tenant.id };
          }
          query = supabase.from(table as NomeDeTabela).upsert(upsertData);
          break;
        }
        default:
          throw new Error(`Operação não suportada: ${operation}`);
      }

      const { data: result, error, count } = await query;

      if (error) {
        throw error;
      }

      // DELETE que não apaga nada não dá erro no banco (a regra de acesso
      // escondeu a linha, ou ela já saiu). Sem linha apagada a tela não pode
      // dizer "excluído" (checkup C20).
      if (operation === 'delete' && count === 0) {
        throw Object.assign(new Error(semLinhaMessage ?? SEM_LINHA_PADRAO), { code: CODIGO_SEM_LINHA });
      }

      return result;
    },
    onSuccess: (data, variables, context) => {
      // Invalidar queries relacionadas
      invalidateQueries.forEach((queryKey) => {
        queryClient.invalidateQueries({ queryKey });
      });

      // Mostrar mensagem de sucesso
      if (successMessage) {
        toast({ title: successMessage });
      }

      // Callback personalizado
      if (onSuccess) {
        onSuccess(data, variables, context);
      }
    },
    onError: (error, variables, context) => {
      // O detalhe técnico (tabela, código, texto do servidor) fica só no log.
      logger.error('Gravação recusada', { table, operation, code: (error as { code?: string } | null)?.code, error: error?.message });

      // Quem tem aviso próprio (onError) avisa sozinho: um aviso só na tela.
      if (!onError || errorMessage) {
        const code = (error as { code?: string } | null)?.code ?? '';
        // Sem linha apagada, trava da Conta sem acesso e limite do teste já
        // trazem a frase certa: a frase genérica da tela não passa por cima.
        const fraseDoServidor =
          code === CODIGO_SEM_LINHA || code === CODIGO_CONTA_SEM_ACESSO || code === CODIGO_LIMITE_DO_TESTE;
        toast({
          title: tituloDoErro(operation === 'delete' ? 'excluir' : 'salvar'),
          description:
            mensagemPorCodigo?.[code] ??
            (fraseDoServidor ? motivoDoErro(error) : errorMessage || motivoDoErro(error)),
          variant: "destructive",
        });
      }

      // Callback personalizado
      if (onError) {
        onError(error, variables, context);
      }
    },
  });
}

// Hook simplificado para operações comuns
export function useSupabaseInsert(tableName: string, options?: Partial<UseSupabaseMutationOptions>) {
  return useSupabaseMutation({
    table: tableName,
    operation: 'insert',
    ...options,
  });
}

export function useSupabaseUpdate(tableName: string, options?: Partial<UseSupabaseMutationOptions>) {
  return useSupabaseMutation({
    table: tableName,
    operation: 'update',
    ...options,
  });
}

export function useSupabaseDelete(tableName: string, options?: Partial<UseSupabaseMutationOptions>) {
  return useSupabaseMutation({
    table: tableName,
    operation: 'delete',
    ...options,
  });
}