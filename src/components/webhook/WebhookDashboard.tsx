import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, MessageSquare } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { useSupabase } from '@/hooks/useSupabase';
import { dataHoraCurtaEmBrasilia } from '@/lib/datas/brasilia';
import { plural } from '@/lib/plural';
import { logger } from '@/lib/logger';

/**
 * Aba Monitoramento de Números (C21 do checkup 2026-12, lote F).
 *
 * Até aqui o quadro lia `webhook_logs`, tabela que ninguém grava desde maio
 * de 2026: todo número aparecia como "sem aviso". Agora ele lê, das mensagens
 * de verdade, quando chegou a última mensagem de cliente em cada número e
 * quantas chegaram nas últimas 24 horas, pela função
 * `numeros_mensagens_recebidas` (migração 20270102000002). A função é
 * SECURITY INVOKER: quem lê só conta as mensagens que já enxerga.
 */
export interface NumeroMonitorado {
  id: string;
  name?: string | null;
}

interface Recebidas {
  whatsapp_instance_id: string;
  ultima_recebida_em: string | null;
  recebidas_24h: number | string | null;
}

const RELEITURA_MS = 60_000;

/** "agora mesmo", "há 5 minutos", "há 3 horas", "há 2 dias". */
export function haQuantoTempo(instante: Date, agora: Date = new Date()): string {
  const minutos = Math.floor((agora.getTime() - instante.getTime()) / 60_000);
  if (minutos < 1) return 'agora mesmo';
  if (minutos < 60) return `há ${plural(minutos, 'minuto', 'minutos')}`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${plural(horas, 'hora', 'horas')}`;
  const dias = Math.floor(horas / 24);
  return `há ${plural(dias, 'dia', 'dias')}`;
}

export function WebhookDashboard({ numeros }: { numeros: readonly NumeroMonitorado[] }) {
  const { supabase } = useSupabase();
  const [porNumero, setPorNumero] = useState<Map<string, Recebidas> | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [lendo, setLendo] = useState(false);
  const ids = numeros.map((n) => n.id);
  const chave = ids.join(',');
  const idsRef = useRef(ids);
  idsRef.current = ids;
  // Em ref: um cliente novo a cada render não pode virar uma nova leitura.
  const clienteRef = useRef(supabase);
  clienteRef.current = supabase;

  const ler = useCallback(async () => {
    const atuais = idsRef.current;
    if (atuais.length === 0) return;
    setLendo(true);
    try {
      const { data, error } = await clienteRef.current.rpc('numeros_mensagens_recebidas' as never, { p_instancias: atuais } as never);
      if (error) throw error;
      const mapa = new Map<string, Recebidas>();
      for (const linha of (Array.isArray(data) ? data : []) as Recebidas[]) mapa.set(linha.whatsapp_instance_id, linha);
      setPorNumero(mapa);
      setFalhou(false);
    } catch (error) {
      logger.error('Erro ao ler as mensagens recebidas por número', {
        error: error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error),
      });
      // Releitura que falha mantém o que já estava na tela.
      setFalhou(true);
    } finally {
      setLendo(false);
    }
  }, []);

  useEffect(() => {
    if (!chave) return;
    void ler();
    const intervalo = setInterval(() => void ler(), RELEITURA_MS);
    return () => clearInterval(intervalo);
  }, [chave, ler]);

  const agora = new Date();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Mensagens recebidas por número</h2>
          <p className="text-muted-foreground">
            Quando chegou a última mensagem de um cliente em cada número da Loja, no horário de Brasília.
          </p>
        </div>
        {numeros.length > 0 && (
          <Button onClick={() => void ler()} disabled={lendo} variant="outline">
            <RefreshCw className={`h-4 w-4 mr-2 ${lendo ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        )}
      </div>

      {numeros.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum número de WhatsApp nesta Loja ainda.</p>
      ) : falhou && porNumero === null ? (
        <ErroAoCarregar
          oQue="as mensagens recebidas por número"
          tentando={lendo}
          onTentarDeNovo={() => void ler()}
        />
      ) : porNumero === null ? (
        <div className="flex items-center justify-center h-32" aria-busy="true">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-info" />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {numeros.map((numero) => {
            const linha = porNumero.get(numero.id);
            const ultima = linha?.ultima_recebida_em ? new Date(linha.ultima_recebida_em) : null;
            const quantas = Number(linha?.recebidas_24h ?? 0);
            return (
              <Card key={numero.id}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">{numero.name || 'Número sem nome'}</CardTitle>
                  <MessageSquare className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </CardHeader>
                <CardContent>
                  {ultima ? (
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between gap-2">
                        <span>Última mensagem recebida:</span>
                        <span className="text-right text-muted-foreground">
                          {haQuantoTempo(ultima, agora)} ({dataHoraCurtaEmBrasilia(ultima)})
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span>Recebidas nas últimas 24 horas:</span>
                        <span className="font-medium" data-testid={`recebidas-24h-${numero.id}`}>{quantas}</span>
                      </div>
                    </div>
                  ) : (
                    <CardDescription>Nenhuma mensagem recebida ainda neste número.</CardDescription>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
