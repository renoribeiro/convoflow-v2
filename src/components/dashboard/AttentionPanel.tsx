import { EmptyState } from '@/components/shared/EmptyState';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  MessageCircle,
  CalendarClock,
  UserX,
  CheckCircle2,
  Check,
  ChevronRight,
  RefreshCw,
} from 'lucide-react';
import { formatDistanceToNowStrict } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAttentionItems, type AttentionType } from '@/hooks/useAttentionItems';
import {
  FRASE_CONVERSAS_OCULTAS,
  FRASE_DO_VAZIO_DO_PAINEL,
  FRASE_DO_VAZIO_SEM_CONVERSAS,
  FRASE_SEM_CONTA_DO_PAINEL,
  TITULO_DO_ERRO_DO_PAINEL,
  TITULO_SEM_CONTA_DO_PAINEL,
  TITULO_DO_VAZIO_DO_PAINEL,
  fraseAbaixoDoPrazo,
  fraseDoQueFaltou,
} from '@/lib/dashboard/precisaDeAtencao';

const TYPE_META: Record<
  AttentionType,
  { icon: typeof MessageCircle; tint: string; label: string }
> = {
  no_reply: { icon: MessageCircle, tint: 'text-status-error', label: 'Sem resposta de uma pessoa' },
  overdue_followup: { icon: CalendarClock, tint: 'text-status-warning', label: 'Follow up atrasado' },
  stalled_contact: { icon: UserX, tint: 'text-status-info', label: 'Parado no funil' },
};

/**
 * Painel "Precisa de Atenção" (checkup 2026-12, C19). A ordem é a de toda
 * tela: carregando, erro, vazio, lista; com uma leitura a menos, mostra o que
 * veio e diz o que falta (nunca "Nada esperando agora"). O Superadmin sem
 * Conta escolhida vê o pedido para escolher uma; com Conta, vê follow ups e
 * contatos parados e uma linha fixa dizendo por que as conversas não aparecem.
 */
export const AttentionPanel = () => {
  const navigate = useNavigate();
  const {
    estado,
    itens,
    total,
    counts,
    faltando,
    abaixoDoPrazo,
    conversasOcultas,
    tentarDeNovo,
    tentando,
    completeFollowup,
    isCompleting,
  } = useAttentionItems();

  const verTodosHref =
    counts.overdue_followup >= counts.no_reply ? '/dashboard/followups' : '/dashboard/conversations';
  const linhaAbaixoDoPrazo = estado === 'vazio' && abaixoDoPrazo ? fraseAbaixoDoPrazo(abaixoDoPrazo) : null;

  return (
    <Card className="border-l-4 border-l-status-warning" data-testid="painel-precisa-de-atencao">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="flex items-center gap-2 text-base font-semibold">
          <AlertTriangle className="h-5 w-5 text-status-warning" />
          Precisa de Atenção
          {total > 0 && (
            <span className="rounded-full bg-status-warning/15 px-2 py-0.5 text-xs font-semibold text-status-warning">
              {total}
            </span>
          )}
        </CardTitle>
        {total > 0 && (
          <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={() => navigate(verTodosHref)}>
            Ver todos
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-2">
        {estado === 'carregando' ? (
          Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)
        ) : estado === 'semConta' ? (
          <EmptyState
            compacto
            icon={<AlertTriangle />}
            title={TITULO_SEM_CONTA_DO_PAINEL}
            description={FRASE_SEM_CONTA_DO_PAINEL}
          />
        ) : estado === 'erro' ? (
          <ErroAoCarregar
            compacto
            oQue="o que precisa de atenção"
            titulo={TITULO_DO_ERRO_DO_PAINEL}
            onTentarDeNovo={tentarDeNovo}
            tentando={tentando}
          />
        ) : estado === 'vazio' ? (
          <>
            <EmptyState
              compacto
              icon={<CheckCircle2 />}
              title={TITULO_DO_VAZIO_DO_PAINEL}
              description={conversasOcultas ? FRASE_DO_VAZIO_SEM_CONVERSAS : FRASE_DO_VAZIO_DO_PAINEL}
            />
            {linhaAbaixoDoPrazo && (
              <p className="text-center text-xs text-muted-foreground" data-testid="painel-abaixo-do-prazo">
                {linhaAbaixoDoPrazo}
              </p>
            )}
          </>
        ) : (
          <>
            {itens.map((item) => {
              const meta = TYPE_META[item.type];
              const Icon = meta.icon;
              const ago = formatDistanceToNowStrict(new Date(item.since), { locale: ptBR });
              return (
                <div
                  key={item.key}
                  className="flex items-center gap-3 rounded-lg border border-border p-2.5 transition-colors hover:bg-muted/50"
                >
                  <div className={cn('shrink-0', meta.tint)}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{item.contactName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {meta.label} · há {ago}
                      {item.detail ? ` · ${item.detail}` : ''}
                    </p>
                  </div>
                  {item.type === 'overdue_followup' && item.followupId ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 shrink-0 gap-1 px-2 text-xs"
                      disabled={isCompleting}
                      onClick={() => completeFollowup(item.followupId!)}
                    >
                      <Check className="h-3.5 w-3.5" />
                      Concluir
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 shrink-0 gap-1 px-2 text-xs"
                      onClick={() => navigate(item.href)}
                    >
                      Abrir
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              );
            })}
            {estado === 'parcial' && (
              <div
                role="alert"
                data-testid="painel-parcial"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2"
              >
                <p className="flex items-start gap-2 text-sm text-foreground">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
                  {fraseDoQueFaltou(faltando)}
                </p>
                <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs" onClick={tentarDeNovo} disabled={tentando}>
                  <RefreshCw className={cn('h-3.5 w-3.5', tentando && 'animate-spin')} aria-hidden="true" />
                  {tentando ? 'Tentando...' : 'Tentar de novo'}
                </Button>
              </div>
            )}
          </>
        )}
        {conversasOcultas && estado !== 'carregando' && estado !== 'semConta' && (
          <p className="text-center text-xs text-muted-foreground" data-testid="painel-conversas-ocultas">
            {FRASE_CONVERSAS_OCULTAS}
          </p>
        )}
      </CardContent>
    </Card>
  );
};
