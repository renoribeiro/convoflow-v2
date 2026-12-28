import { useQuery } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/lib/queryClient';
import { lerEstadoDoBoleto, type EstadoDoBoleto } from '@/lib/billing/boletoNaTela';

/** A chave da consulta: "Reconferir acesso" invalida [TENANT] e leva esta junto. */
export const chaveDoEstadoDoBoleto = (contaId: string | null) => [QUERY_KEYS.TENANT, 'boleto-estado', contaId] as const;

/**
 * O boleto da Conta, como o servidor diz (cobranca-boleto › estado). Só para o
 * Gerente da própria Conta (`ativo`). Erro ou carregando: `estado` nulo, e a
 * tela segue só com cartão, como antes do boleto.
 */
export function useEstadoDoBoleto(contaId: string | null, ativo: boolean) {
  const consulta = useQuery({
    queryKey: chaveDoEstadoDoBoleto(contaId),
    enabled: ativo && !!contaId,
    retry: false,
    staleTime: 60_000,
    queryFn: (): Promise<EstadoDoBoleto | null> => lerEstadoDoBoleto(),
  });
  return {
    estado: consulta.data ?? null,
    carregando: ativo && !!contaId && consulta.isLoading,
    /** A leitura falhou (rede, servidor): a tela mostra o erro, nunca "Assinar agora". */
    erro: ativo && !!contaId && consulta.isError,
    recarregar: consulta.refetch,
  };
}
