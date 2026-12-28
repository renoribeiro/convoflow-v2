import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useMemo } from 'react';
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery';

/**
 * Variáveis personalizadas disponíveis na conta (tenant) para uso nas automações.
 *
 * IMPORTANTE: a fonte da verdade são os PRÓPRIOS NÓS dos chatbots — o nome da
 * variável é definido inline no nó "Fazer Pergunta" (data.save_to_variable) e no
 * nó "Salvar Variável" (data.variable_name). A tabela `chatbot_variables` é um
 * registro opcional que nem sempre é populado, então não dá para depender só dela.
 *
 * Agregamos por nome (deduplicado) os dois: variáveis usadas nos nós + as
 * registradas em `chatbot_variables`. Ambas as queries são tenant-scoped pelo
 * useSupabaseQuery.
 */
export function useTenantVariables() {
  // Variáveis usadas de fato nos nós (ask_question / set_variable).
  const leituraNos = useSupabaseQuery({
    table: 'chatbot_nodes',
    queryKey: ['tenant-variable-nodes'],
    select: 'node_type, data',
    filters: [{ column: 'node_type', operator: 'in', value: ['ask_question', 'set_variable'] }],
  });
  const nodeRows = leituraNos.data ?? [];

  // Registro opcional (caso algum bot tenha gravado lá).
  const leituraRegistro = useSupabaseQuery({
    table: 'chatbot_variables',
    queryKey: ['tenant-variables-registry'],
    select: 'name',
  });
  const regRows = leituraRegistro.data ?? [];

  const customVariables = useMemo(() => {
    const set = new Set<string>();

    for (const r of nodeRows as unknown as { node_type: string; data: Record<string, unknown> | null }[]) {
      const d = r?.data ?? {};
      const raw = r?.node_type === 'ask_question' ? d['save_to_variable'] : d['variable_name'];
      if (typeof raw === 'string' && raw.trim() !== '') set.add(raw.trim());
    }

    for (const r of regRows as unknown as { name: string }[]) {
      if (typeof r?.name === 'string' && r.name.trim() !== '') set.add(r.name.trim());
    }

    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [nodeRows, regRows]);

  // As variáveis vêm dos nós: sem eles a lista sairia incompleta, então a
  // falha dos nós conta como lista que não carregou (lote E do checkup).
  const falhou = falhouSemDado(leituraNos);
  return {
    customVariables,
    isLoading: leituraNos.isLoading || leituraRegistro.isLoading,
    falhou,
    tentarDeNovo: () => {
      if (leituraNos.isError) void leituraNos.refetch();
      if (leituraRegistro.isError) void leituraRegistro.refetch();
    },
    tentando: (leituraNos.isError && leituraNos.isFetching) || (leituraRegistro.isError && leituraRegistro.isFetching),
  };
}
