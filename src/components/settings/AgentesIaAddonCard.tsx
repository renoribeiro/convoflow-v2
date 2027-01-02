/**
 * Cartão "Agentes de IA" de Configurações › Assinatura (só Gerente): contratar
 * e desligar o complemento. Escondido enquanto AGENTES_IA_ADDON_RELEASED for
 * false, e enquanto o preço não estiver salvo em Admin › Ajustes de IA.
 */
import { comMarca } from '@/lib/marca/atual';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Gasto, MotivoDoComplemento } from '@/hooks/useAgentesIaAdmin';
import { supabase } from '@/integrations/supabase/client';
import { AGENTES_IA_ADDON_RELEASED } from '@/lib/agentesIa/release';
import { formatCents } from '@/lib/billing/adminBilling';
import { dataCurta } from '@/lib/billing/subscriptionActions';
import { mensagemDaEdgeFunction } from '@/lib/edgeFunctionError';

interface MeuComplemento {
  ativo: boolean;
  motivo: MotivoDoComplemento;
  ate: string | null;
  gasto: Gasto;
  preco_centavos: number | null;
}

const CHAVE = ['agentes-ia-complemento'] as const;
const FALHA = 'Não foi possível mudar o complemento agora. Tente de novo.';

export function AgentesIaAddonCard({ status, liberado = AGENTES_IA_ADDON_RELEASED }: {
  /** subscription_status da Conta. */
  status: string | null | undefined;
  /** Sobrescreve a chave (testes). */
  liberado?: boolean;
}) {
  const qc = useQueryClient();
  const [confirmando, setConfirmando] = useState<boolean | null>(null);
  const leitura = useQuery({
    queryKey: CHAVE,
    enabled: liberado,
    queryFn: async (): Promise<MeuComplemento | null> => {
      const { data: r, error } = await supabase.rpc('agentes_ia_meu_complemento');
      if (error) throw error;
      return (r as unknown as MeuComplemento | null) ?? null;
    },
  });
  const { data } = leitura;
  const mudar = useMutation({
    mutationFn: async (ligar: boolean) => {
      const { data: r, error } = await supabase.functions.invoke('agentes-ia-complemento', { body: { ligar } });
      if (error) throw new Error(await mensagemDaEdgeFunction(error, FALHA));
      if (!(r as { ok?: boolean } | null)?.ok) throw new Error((r as { error?: string } | null)?.error || FALHA);
    },
    onSuccess: (_r, ligar) => {
      toast.success(ligar ? 'Agentes de IA contratados.' : 'Agentes de IA desligados.');
      setConfirmando(null);
    },
    onError: (e: Error) => toast.error('O complemento não mudou', { description: e.message }),
    onSettled: () => qc.invalidateQueries({ queryKey: CHAVE }),
  });

  // Leitura que falhou não some com o cartão: quem contratou continuaria sem
  // ver o complemento (lote E do checkup 2026-12).
  if (liberado && falhouSemDado(leitura)) {
    return (
      <Card data-testid="cartao-agentes-ia">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5" aria-hidden="true" /> Agentes de IA
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ErroAoCarregar
            compacto
            oQue="o complemento Agentes de IA"
            tentando={leitura.isFetching}
            onTentarDeNovo={() => void leitura.refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  if (!liberado || !data || data.preco_centavos === null) return null;

  const preco = formatCents(data.preco_centavos);
  const ligado = data.motivo === 'pago';
  const podeMexer = status === 'active';
  const texto =
    data.motivo === 'teste_gratis'
      ? 'Disponível depois do teste grátis.'
      : data.motivo === 'manual'
        ? comMarca('Os Agentes de IA desta Conta são liberados pelo ConvoFlow.')
        : data.motivo === 'ate_fim_do_ciclo'
          ? `Desligado. Funciona até ${dataCurta(data.ate) ?? 'o fim do mês já pago'}.`
          : status === 'past_due'
            ? 'Atualize o cartão antes de mexer nos Agentes de IA.'
            : !podeMexer
              ? 'Assine o plano para contratar os Agentes de IA.'
              : ligado
                ? 'Contratado. Cada Loja monta o agente dela na tela Agentes de IA.'
                : 'Um agente que responde os clientes nas conversas, com o que a sua Loja ensinar.';
  const mostraBotao = podeMexer && data.motivo !== 'manual';
  const uso = data.gasto === 'repassar' ? ' O gasto com a IA de cada mês vem na fatura seguinte, na linha "Uso do Agente de IA".' : '';

  return (
    <>
      <Card data-testid="cartao-agentes-ia">
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <Bot className="h-5 w-5" aria-hidden="true" /> Agentes de IA
            </span>
            {data.ativo && <Badge>Ligado</Badge>}
          </CardTitle>
          <CardDescription>
            {preco} por mês, por Conta.{uso}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-muted-foreground">{texto}</p>
          {mostraBotao && (
            <Button variant={ligado ? 'outline' : 'default'} disabled={mudar.isPending} onClick={() => setConfirmando(!ligado)}>
              {ligado ? 'Desligar os Agentes de IA' : data.motivo === 'ate_fim_do_ciclo' ? 'Ligar de novo' : `Contratar por ${preco}/mês`}
            </Button>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={confirmando !== null} onOpenChange={(aberto) => !aberto && !mudar.isPending && setConfirmando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmando ? 'Contratar os Agentes de IA?' : 'Desligar os Agentes de IA?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {!confirmando
                ? 'O valor sai da próxima fatura, sem crédito. Os agentes funcionam até o fim do mês já pago.'
                : data.motivo === 'ate_fim_do_ciclo'
                  ? `Como este mês já está pago, ligar de novo não cobra nada agora. No próximo mês volta o valor de ${preco}.${uso}`
                  : `São ${preco} por mês. Na próxima fatura entra o valor proporcional aos dias que faltam deste mês.${uso}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={mudar.isPending}>Voltar</AlertDialogCancel>
            <Button disabled={mudar.isPending} onClick={() => mudar.mutate(confirmando === true)}>
              {mudar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
              {confirmando ? 'Contratar' : 'Desligar'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
