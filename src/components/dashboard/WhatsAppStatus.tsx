import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { Smartphone, Wifi, WifiOff, Loader2, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useWhatsAppInstances } from '@/hooks/useWhatsAppInstances';
import { LojaWideHint } from '@/components/shared/LojaWideHint';

export const WhatsAppStatus = () => {
  const navigate = useNavigate();
  const { instances, isLoading, falhou, tentarDeNovo, tentando } = useWhatsAppInstances();
  
  const handleManage = () => {
    navigate('/dashboard/whatsapp-numbers');
  };

  // Normaliza status entre providers (Evolution: open/close/connecting/qrcode;
  // WAHA/Meta: connected/disconnected/connecting).
  const normalizeStatus = (status: string): 'connected' | 'connecting' | 'disconnected' => {
    switch (status) {
      case 'connected':
      case 'open':
        return 'connected';
      case 'connecting':
      case 'qrcode':
        return 'connecting';
      case 'disconnected':
      case 'close':
      default:
        return 'disconnected';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (normalizeStatus(status)) {
      case 'connected':
        return <Wifi className="h-4 w-4 text-success" />;
      case 'connecting':
        return <Loader2 className="h-4 w-4 text-warning animate-spin" />;
      default:
        return <WifiOff className="h-4 w-4 text-destructive" />;
    }
  };

  const getStatusColor = (status: string) => {
    switch (normalizeStatus(status)) {
      case 'connected':
        return 'bg-success text-success-foreground hover:bg-success';
      case 'connecting':
        return 'bg-warning text-warning-foreground hover:bg-warning';
      default:
        return 'bg-destructive text-destructive-foreground hover:bg-destructive';
    }
  };

  const getStatusText = (status: string) => {
    switch (normalizeStatus(status)) {
      case 'connected':
        return 'Conectado';
      case 'connecting':
        return 'Conectando';
      default:
        return 'Desconectado';
    }
  };
  
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-lg font-semibold">Status WhatsApp</CardTitle>
        <Button variant="outline" size="sm" onClick={handleManage}>
          <Settings className="h-4 w-4 mr-2" />
          Gerenciar
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="flex items-center justify-between p-3 border rounded-lg">
              <div className="flex items-center space-x-3">
                <Skeleton className="h-4 w-4 rounded" />
                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-5 w-20" />
                  </div>
                  <Skeleton className="h-3 w-40" />
                  <Skeleton className="h-3 w-36" />
                </div>
              </div>
              <div className="text-right space-y-1">
                <Skeleton className="h-4 w-8" />
                <Skeleton className="h-3 w-20" />
              </div>
            </div>
          ))
        ) : falhou ? (
          <ErroAoCarregar
            compacto
            oQue="os números de WhatsApp"
            tentando={tentando}
            onTentarDeNovo={tentarDeNovo}
          />
        ) : instances.length === 0 ? (
          <div className="text-center py-4 text-muted-foreground">
            Nenhum número de WhatsApp conectado
          </div>
        ) : (
          instances.map((instance) => (
            <div key={instance.id} className="flex items-center justify-between p-3 border rounded-lg">
              <div className="flex items-center space-x-3">
                {getStatusIcon(instance.status)}
                
                <div>
                  <div className="flex items-center space-x-2">
                    <h4 className="font-medium text-foreground">{instance.name}</h4>
                    <Badge 
                      variant="secondary" 
                      className={`text-xs ${getStatusColor(instance.status)}`}
                    >
                      {getStatusText(instance.status)}
                    </Badge>
                  </div>
                  
                  <p className="text-sm text-muted-foreground">
                    {instance.number}
                  </p>
                  
                  <p className="text-xs text-muted-foreground">
                    Última atualização: {instance.lastSeen}
                  </p>
                </div>
              </div>
              
              <div className="text-right">
                <div className="text-sm font-medium text-foreground">
                  {instance.messagesCount}
                </div>
                <div className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                  mensagens hoje
                  <LojaWideHint />
                </div>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
};