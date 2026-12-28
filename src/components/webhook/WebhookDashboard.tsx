import { plural } from '@/lib/plural';
import { formatarPorcentagem } from '@/lib/utils';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ResponsiveTable, type ResponsiveColumn } from '@/components/shared/ResponsiveTable';
import { ScrollArea } from '@/components/ui/scroll-area';
import { RefreshCw, Activity, AlertTriangle, CheckCircle, Clock, Zap } from 'lucide-react';
import { useSupabase } from '@/hooks/useSupabase';
import { logger } from '@/lib/logger';

// Tipo do aviso como o provedor manda (em inglês) → o que a pessoa lê.
const NOME_DO_AVISO: Record<string, string> = {
  'messages.upsert': 'Mensagem',
  'messages.update': 'Situação da mensagem',
  'messages.delete': 'Mensagem apagada',
  'message': 'Mensagem',
  'message.any': 'Mensagem',
  'message.ack': 'Situação da mensagem',
  'connection.update': 'Conexão',
  'session.status': 'Conexão',
  'qrcode.updated': 'QR Code',
  'contacts.upsert': 'Contato',
  'contacts.update': 'Contato',
  'chats.upsert': 'Conversa',
  'chats.update': 'Conversa',
  'send.message': 'Mensagem enviada',
};
const nomeDoAviso = (tipo: string | null | undefined) =>
  (tipo && (NOME_DO_AVISO[tipo] ?? NOME_DO_AVISO[tipo.toLowerCase()])) || 'Outro aviso';

interface WebhookLog {
  id: string;
  instance_name: string;
  event_type: string;
  http_status: number;
  processing_time_ms: number;
  error_message?: string;
  created_at: string;
  destination?: string;
  sender?: string;
}

interface WebhookStats {
  total_events: number;
  success_rate: number;
  avg_processing_time: number;
  error_count: number;
  events_last_hour: number;
}

interface InstanceStatus {
  instance_name: string;
  last_event: string;
  status: 'active' | 'inactive' | 'error';
  event_count: number;
  error_count: number;
}

export function WebhookDashboard() {
  const { supabase } = useSupabase();
  const [logs, setLogs] = useState<WebhookLog[]>([]);
  const [stats, setStats] = useState<WebhookStats | null>(null);
  const [instanceStatuses, setInstanceStatuses] = useState<InstanceStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // Leitura que falhou sem nada antes na tela: o quadro diz isso, nunca 0 nem
  // lista vazia. Releitura de 30 s que falha mantém o que já estava (lote E do
  // checkup 2026-12). Sem aviso flutuante: ele repetiria a cada 30 s.
  const [falhou, setFalhou] = useState({ stats: false, logs: false, numeros: false });
  const marcar = (parte: keyof typeof falhou, valor: boolean) =>
    setFalhou((atual) => (atual[parte] === valor ? atual : { ...atual, [parte]: valor }));
  const [numerosCarregados, setNumerosCarregados] = useState(false);
  const [logsCarregados, setLogsCarregados] = useState(false);

  const fetchWebhookStats = async () => {
    try {
      const { data, error } = await supabase
        .from('webhook_logs')
        .select('*')
        .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

      if (error) throw error;

      const totalEvents = data.length;
      const successEvents = data.filter(log => log.http_status! >= 200 && log.http_status! < 300).length;
      const errorEvents = data.filter(log => log.http_status! >= 400).length;
      const eventsLastHour = data.filter(log => 
        new Date(log.created_at) > new Date(Date.now() - 60 * 60 * 1000)
      ).length;
      
      const avgProcessingTime = data.length > 0 
        ? data.reduce((sum, log) => sum + (log.processing_time_ms || 0), 0) / data.length
        : 0;

      setStats({
        total_events: totalEvents,
        success_rate: totalEvents > 0 ? (successEvents / totalEvents) * 100 : 0,
        avg_processing_time: avgProcessingTime,
        error_count: errorEvents,
        events_last_hour: eventsLastHour
      });
      marcar('stats', false);
    } catch (error) {
      logger.error('Erro ao carregar as estatísticas dos avisos', { error: error instanceof Error ? error.message : String(error) });
      marcar('stats', true);
    }
  };

  const fetchRecentLogs = async () => {
    try {
      const { data, error } = await supabase
        .from('webhook_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;
      setLogs((data || []) as WebhookLog[]);
      setLogsCarregados(true);
      marcar('logs', false);
    } catch (error) {
      logger.error('Erro ao carregar os últimos avisos', { error: error instanceof Error ? error.message : String(error) });
      marcar('logs', true);
    }
  };

  const fetchInstanceStatuses = async () => {
    try {
      const { data, error } = await supabase
        .from('webhook_logs')
        .select('instance_name, created_at, http_status')
        .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
        .order('created_at', { ascending: false });

      if (error) throw error;

      const instanceMap = new Map<string, InstanceStatus>();
      
      data?.forEach(log => {
        const instanceName = log.instance_name;
        if (!instanceMap.has(instanceName)) {
          instanceMap.set(instanceName, {
            instance_name: instanceName,
            last_event: log.created_at,
            status: 'inactive',
            event_count: 0,
            error_count: 0
          });
        }
        
        const instance = instanceMap.get(instanceName)!;
        instance.event_count++;
        
        if (log.http_status! >= 400) {
          instance.error_count++;
        }
        
        // Determine status based on recent activity and errors
        const lastEventTime = new Date(instance.last_event);
        const isRecent = Date.now() - lastEventTime.getTime() < 30 * 60 * 1000; // 30 minutes
        
        if (instance.error_count > instance.event_count * 0.5) {
          instance.status = 'error';
        } else if (isRecent) {
          instance.status = 'active';
        } else {
          instance.status = 'inactive';
        }
      });

      setInstanceStatuses(Array.from(instanceMap.values()));
      setNumerosCarregados(true);
      marcar('numeros', false);
    } catch (error) {
      logger.error('Erro ao carregar o estado dos números', { error: error instanceof Error ? error.message : String(error) });
      marcar('numeros', true);
    }
  };

  const refreshData = async () => {
    setRefreshing(true);
    await Promise.all([
      fetchWebhookStats(),
      fetchRecentLogs(),
      fetchInstanceStatuses()
    ]);
    setRefreshing(false);
  };

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      await refreshData();
      setLoading(false);
    };

    loadData();

    // Auto-refresh every 30 seconds
    const interval = setInterval(refreshData, 30000);
    return () => clearInterval(interval);
  }, []);

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'active':
        return <CheckCircle className="h-4 w-4 text-success" />;
      case 'error':
        return <AlertTriangle className="h-4 w-4 text-destructive" />;
      default:
        return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const getStatusBadge = (httpStatus: number) => {
    if (httpStatus >= 200 && httpStatus < 300) {
      return <Badge variant="default" className="bg-success/10 text-success">Recebido</Badge>;
    } else if (httpStatus >= 400) {
      return <Badge variant="destructive">Erro</Badge>;
    }
    return <Badge variant="secondary">Registrando</Badge>;
  };

  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2).replace('.', ',')} s`;
  };

  const formatRelativeTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    
    if (diffMins < 1) return 'Agora';
    if (diffMins < 60) return `${diffMins}m atrás`;
    if (diffHours < 24) return `${diffHours}h atrás`;
    return date.toLocaleDateString('pt-BR');
  };

  const semStats = falhou.stats && stats === null;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-info"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Avisos dos números</h2>
          <p className="text-muted-foreground">
            Cada número avisa o ConvoFlow quando uma mensagem chega ou muda de situação. Aqui você vê se esses avisos estão chegando.
          </p>
        </div>
        <Button onClick={refreshData} disabled={refreshing} variant="outline">
          <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
          Atualizar
        </Button>
      </div>

      {/* Stats Cards */}
      {semStats && (
        <ErroAoCarregar
          cartao
          oQue="os números dos avisos"
          tentando={refreshing}
          onTentarDeNovo={() => void refreshData()}
        />
      )}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avisos recebidos</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{semStats ? '—' : stats?.total_events || 0}</div>
            <p className="text-xs text-muted-foreground">Últimas 24h</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Recebidos sem erro</CardTitle>
            <CheckCircle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{semStats ? '—' : formatarPorcentagem(stats?.success_rate ?? 0)}</div>
            <p className="text-xs text-muted-foreground">Dos avisos recebidos</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Tempo médio</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{semStats ? '—' : formatDuration(stats?.avg_processing_time || 0)}</div>
            <p className="text-xs text-muted-foreground">Para registrar cada aviso</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Erros</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{semStats ? '—' : stats?.error_count || 0}</div>
            <p className="text-xs text-muted-foreground">Últimas 24h</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Última hora</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{semStats ? '—' : stats?.events_last_hour || 0}</div>
            <p className="text-xs text-muted-foreground">Avisos recebidos</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="logs" className="space-y-4">
        <TabsList>
          <TabsTrigger value="logs">Últimos avisos</TabsTrigger>
          <TabsTrigger value="instances">Estado dos números</TabsTrigger>
        </TabsList>

        <TabsContent value="logs" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Últimos avisos</CardTitle>
              <CardDescription>
                Os 50 avisos mais recentes de todos os números
              </CardDescription>
            </CardHeader>
            <CardContent>
              {falhou.logs && !logsCarregados ? (
                <ErroAoCarregar
                  compacto
                  oQue="os últimos avisos"
                  tentando={refreshing}
                  onTentarDeNovo={() => void refreshData()}
                />
              ) : (
              <ScrollArea className="h-96">
                <ResponsiveTable
                  ariaLabel="Últimos avisos dos números"
                  rows={logs}
                  rowKey={(log) => log.id}
                  empty="Nenhum evento ainda."
                  columns={[
                    { key: 'instancia', header: 'Número', card: 'title', cellClassName: 'font-medium', cell: (log) => log.instance_name },
                    { key: 'evento', header: 'Tipo de aviso', card: 'badge', cell: (log) => <Badge variant="outline">{nomeDoAviso(log.event_type)}</Badge> },
                    { key: 'status', header: 'Resultado', card: 'badge', cell: (log) => getStatusBadge(log.http_status) },
                    { key: 'tempo', header: 'Tempo', cell: (log) => formatDuration(log.processing_time_ms) },
                    { key: 'quando', header: 'Quando', cell: (log) => formatRelativeTime(log.created_at) },
                  ]}
                />
              </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="instances" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Estado dos números</CardTitle>
              <CardDescription>
                Como está cada número de WhatsApp agora
              </CardDescription>
            </CardHeader>
            <CardContent>
              {falhou.numeros && !numerosCarregados ? (
                <ErroAoCarregar
                  compacto
                  oQue="o estado dos números"
                  tentando={refreshing}
                  onTentarDeNovo={() => void refreshData()}
                />
              ) : instanceStatuses.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum número mandou aviso nas últimas 24 horas.</p>
              ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {instanceStatuses.map((instance) => (
                  <Card key={instance.instance_name}>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium">
                        {instance.instance_name}
                      </CardTitle>
                      {getStatusIcon(instance.status)}
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span>Avisos:</span>
                          <span className="font-medium">{instance.event_count}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span>Erros:</span>
                          <span className="font-medium text-destructive">{instance.error_count}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span>Último aviso:</span>
                          <span className="text-muted-foreground">
                            {formatRelativeTime(instance.last_event)}
                          </span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}