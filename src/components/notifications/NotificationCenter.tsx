import { comMarca } from '@/lib/marca/atual';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import React, { useEffect, useState } from 'react';
import { Bell, X, AlertTriangle, Info, CheckCircle } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { safeNotificationLink } from '@/lib/notifications/safeLink';

interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  is_read: boolean;
  created_at: string;
  action_url?: string | null;
  action_label?: string | null;
  metadata?: Record<string, any> | null;
}

interface NotificationCenterProps {
  className?: string;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({ className = '' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  // Trocou de tela (um clique no menu lateral, um link do próprio aviso), o
  // painel fecha.
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);
  const queryClient = useQueryClient();

  // Notificações são por usuário — o RLS (user_id = auth.uid()) já escopa,
  // então NÃO filtramos por tenant (uma notificação de plataforma pode ter
  // tenant_id nulo). Consulta direta em vez de useSupabaseQuery (que forçaria
  // o filtro tenant_id e quebraria isso).
  const leituraNotificacoes = useQuery({
    queryKey: ['notifications', user?.id],
    enabled: !!user?.id,
    queryFn: async (): Promise<Notification[]> => {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as Notification[];
    },
  });

  const { data: notifications = [] } = leituraNotificacoes;
  // Leitura que falhou não vira "Nenhuma notificação" (lote E do checkup 2026-12).
  const notificacoesFalharam = falhouSemDado(leituraNotificacoes);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });

  const handleMarkAsRead = async (notificationId: string) => {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId);
    if (error) {
      toast({ title: 'Não deu certo', description: 'Não foi possível marcar como lida.', variant: 'destructive' });
      return;
    }
    invalidate();
  };

  const handleMarkAllAsRead = async () => {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('is_read', false);
    if (error) {
      toast({ title: 'Não deu certo', description: 'Não foi possível marcar todas como lidas.', variant: 'destructive' });
      return;
    }
    invalidate();
  };

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.is_read) {
      handleMarkAsRead(notification.id);
    }
    // Links internos (ex.: /dashboard/...) navegam na app; externos só se
    // https:// — qualquer outra coisa (javascript:, http:, //site) é ignorada.
    const link = safeNotificationLink(notification.action_url);
    if (link?.kind === 'internal') {
      navigate(link.path);
      setIsOpen(false);
    } else if (link?.kind === 'external') {
      window.open(link.href, '_blank', 'noopener,noreferrer');
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'success':
        return <CheckCircle className="h-4 w-4 text-success" />;
      case 'warning':
        return <AlertTriangle className="h-4 w-4 text-warning" />;
      case 'error':
        return <X className="h-4 w-4 text-error" />;
      default:
        return <Info className="h-4 w-4 text-info" />;
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffInHours = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60));
    
    if (diffInHours < 1) {
      return 'Agora mesmo';
    } else if (diffInHours < 24) {
      return `${diffInHours}h atrás`;
    } else {
      return date.toLocaleDateString('pt-BR');
    }
  };

  return (
    // Popover do Radix, sem `modal` (com modal, tocar fora deixa de fechar no
    // celular). Ele mede a tela: no celular o painel nunca passa da borda (antes
    // abria preso à direita do sino e saía 28 px pela esquerda). Esc fecha, o
    // foco entra no painel e volta ao sino (checkup item 8, T09).
    <div className={className}>
      <Popover open={isOpen} onOpenChange={setIsOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative h-8 w-8"
            aria-label={unreadCount > 0 ? `Notificações, ${unreadCount} não ${unreadCount === 1 ? 'lida' : 'lidas'}` : 'Notificações'}
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span
                aria-hidden
                className="absolute -top-0.5 -right-0.5 bg-destructive text-destructive-foreground text-[10px] font-medium rounded-full h-4 min-w-4 px-1 flex items-center justify-center"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </Button>
        </PopoverTrigger>

        <PopoverContent
          align="end"
          sideOffset={8}
          collisionPadding={8}
          aria-label="Notificações"
          data-painel-notificacoes
          className="flex w-[min(24rem,calc(100vw-1rem))] max-h-[min(28rem,var(--radix-popover-content-available-height))] flex-col overflow-hidden p-0"
        >
          {/* Header */}
          <div className="p-4 border-b border-border flex items-center justify-between gap-2 shrink-0">
            <h3 className="text-lg font-semibold">Notificações</h3>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllAsRead}
                  className="text-sm text-accent hover:text-accent/80 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Marcar todas como lidas
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="text-muted-foreground hover:text-foreground rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Fechar notificações"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Lista de notificações */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {notificacoesFalharam ? (
              <div className="p-4">
                <ErroAoCarregar
                  compacto
                  oQue="as notificações"
                  tentando={leituraNotificacoes.isFetching}
                  onTentarDeNovo={() => void leituraNotificacoes.refetch()}
                />
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                <Bell className="h-12 w-12 mx-auto mb-4 text-muted-foreground/40" />
                <p>Nenhuma notificação</p>
              </div>
            ) : (
              <ul aria-label="Avisos">
                {notifications.map((notification) => (
                  <li key={notification.id}>
                    {/* Cada aviso é um botão: o Tab chega, Enter abre. */}
                    <button
                      type="button"
                      className={cn(
                        'block w-full text-left p-4 border-b border-border hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                        !notification.is_read && 'bg-accent/10 border-l-4 border-l-accent',
                      )}
                      onClick={() => handleNotificationClick(notification)}
                    >
                      <span className="flex items-start gap-3">
                        {getNotificationIcon(notification.type)}
                        <span className="block flex-1 min-w-0">
                          <span className="flex items-center justify-between">
                            <span className={cn(
                              'block text-sm truncate',
                              !notification.is_read
                                ? 'font-semibold text-foreground'
                                : 'font-medium text-muted-foreground',
                            )}>
                              {!notification.is_read && <span className="sr-only">Não lida: </span>}
                              {comMarca(notification.title)}
                            </span>
                            <span className="text-xs text-muted-foreground ml-2 flex-shrink-0">
                              {formatDate(notification.created_at)}
                            </span>
                          </span>
                          <span className="block text-sm text-muted-foreground mt-1 line-clamp-2">
                            {comMarca(notification.message)}
                          </span>
                          {notification.action_label && (
                            <span className="mt-2 inline-block text-xs text-accent">
                              {notification.action_label}
                            </span>
                          )}
                        </span>
                        {!notification.is_read && (
                          <span aria-hidden className="w-2 h-2 bg-accent rounded-full mt-2 flex-shrink-0" />
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Footer */}
          {notifications.length > 0 && (
            <div className="p-3 border-t border-border bg-muted/50 shrink-0">
              <button
                type="button"
                className="w-full text-sm text-center text-accent hover:text-accent/80 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => {
                  setIsOpen(false);
                  navigate('/dashboard/notifications');
                }}
              >
                Ver todas as notificações
              </button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
};
export default NotificationCenter;