import { useQuery } from '@tanstack/react-query';
import { MessageSquareOff } from 'lucide-react';

import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { EmptyState } from '@/components/shared/EmptyState';
import { estadoDaLista } from '@/lib/query/estadoDaLista';
import { plural } from '@/lib/plural';
import { fraseDoMotivo, NOME_DO_PROVEDOR, NOME_DA_SITUACAO, type LinhaDoResumo } from '@/lib/whatsapp/mensagensNaoGravadas';

const DIAS = 30;

/**
 * Mensagens que os webhooks do WhatsApp não gravaram (20270104000001), só a
 * contagem por motivo. Nada de texto, telefone ou nome: a tabela nem guarda.
 * A função mensagens_ignoradas_resumo recusa quem não é Superadmin (42501).
 */
export const MensagensNaoGravadas = () => {
  const resumo = useQuery({
    queryKey: ['settings', 'mensagens-nao-gravadas', DIAS],
    queryFn: async (): Promise<LinhaDoResumo[]> => {
      const { data, error } = await (supabase as any).rpc('mensagens_ignoradas_resumo', { p_dias: DIAS });
      if (error) throw error;
      return (data ?? []) as LinhaDoResumo[];
    },
  });

  const estado = estadoDaLista(resumo);
  const linhas = resumo.data ?? [];
  const total = linhas.reduce((s, l) => s + Number(l.total), 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MessageSquareOff className="w-5 h-5" /> Mensagens não gravadas
        </CardTitle>
        <CardDescription>
          Mensagens de WhatsApp que chegaram ao ConvoFlow nos últimos {DIAS} dias e não entraram nas
          Conversas, contadas por motivo. Só números: nenhum texto, telefone ou nome.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {estado === 'erro' ? (
          <ErroAoCarregar
            compacto
            oQue="as mensagens não gravadas"
            erro={resumo.error}
            onTentarDeNovo={() => void resumo.refetch()}
            tentando={resumo.isFetching}
          />
        ) : estado === 'carregando' ? (
          <Skeleton className="h-28 w-full" />
        ) : estado === 'vazio' ? (
          <EmptyState compacto icon={<MessageSquareOff />} title="Nenhuma mensagem ficou de fora" description={`Nos últimos ${DIAS} dias, tudo o que chegou foi gravado.`} />
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{plural(total, 'mensagem', 'mensagens')} no total.</p>
            <ul className="divide-y rounded-md border">
              {linhas.map((l) => (
                <li
                  key={`${l.provedor}-${l.motivo}-${l.situacao}`}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2 text-sm"
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{fraseDoMotivo(l.motivo)}</span>{' '}
                    <span className="text-muted-foreground">
                      ({NOME_DO_PROVEDOR[l.provedor] ?? l.provedor}, {NOME_DA_SITUACAO[l.situacao] ?? l.situacao})
                    </span>
                  </span>
                  <span className="tabular-nums font-semibold">{Number(l.total)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default MensagensNaoGravadas;
