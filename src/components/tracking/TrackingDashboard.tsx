import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { EmptyState } from '@/components/shared/EmptyState';
import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ResponsiveTable } from '@/components/shared/ResponsiveTable';
import { TrafficChart } from './TrafficChart';
import { SourceBreakdown } from './SourceBreakdown';
import { AnunciosConversas } from './AnunciosConversas';
import { DashboardCardSkeleton } from '@/components/shared/Skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  TrendingUp,
  TrendingDown,
  Users,
  Target,
  Globe,
  Facebook,
  Instagram,
  Search,
  AlertCircle,
  Megaphone,
  Store,
} from 'lucide-react';
import { useEscopoDoRastreamento, useRastreamentoResumo } from '@/hooks/useTracking';
import {
  PeriodoRastreamento,
  fontesSomadas,
  nomeDaLoja,
  variacao,
} from '@/lib/rastreamento/resumo';

// Mapeamento de ícones por tipo de fonte
const getSourceIcon = (sourceType: string) => {
  const iconMap: Record<string, any> = {
    'facebook': Facebook,
    'instagram': Instagram,
    'google': Search,
    'organic': Globe,
    'direct': Users,
    'email': Target,
    'social': Instagram,
    'paid': Search,
    'referral': Globe,
  };
  return iconMap[sourceType.toLowerCase()] || Globe;
};

// Mapeamento de cores por tipo de fonte. Lote 7: as séries dos gráficos
// (--chart-*), em quadrado suave; o ícone fica na cor do texto.
const getSourceColor = (sourceType: string) => {
  const colorMap: Record<string, string> = {
    'facebook': 'bg-chart-2/20',
    'instagram': 'bg-chart-6/25',
    'google': 'bg-chart-1/20',
    'organic': 'bg-chart-4/20',
    'direct': 'bg-muted',
    'email': 'bg-chart-8/20',
    'social': 'bg-chart-5/20',
    'paid': 'bg-chart-7/25',
    'referral': 'bg-chart-3/20',
  };
  return colorMap[sourceType.toLowerCase()] || 'bg-muted';
};

const numero = new Intl.NumberFormat('pt-BR');

function Tendencia({ atual, anterior }: { atual: number; anterior: number }) {
  const v = variacao(atual, anterior);
  if (v === null) {
    return <span className="text-sm text-muted-foreground">sem dados no período anterior</span>;
  }
  const sobe = v >= 0;
  return (
    <>
      {sobe ? (
        <TrendingUp className="w-4 h-4 text-success mr-1" />
      ) : (
        <TrendingDown className="w-4 h-4 text-destructive mr-1" />
      )}
      <span className={`text-sm ${sobe ? 'text-success' : 'text-destructive'}`}>
        {Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
      </span>
      <span className="text-sm text-muted-foreground ml-1">vs período anterior</span>
    </>
  );
}

interface CartaoProps {
  titulo: string;
  valor: string;
  icone: ReactNode;
  fundo: string;
  rodape: ReactNode;
}

function Cartao({ titulo, valor, icone, fundo, rodape }: CartaoProps) {
  return (
    <Card>
      <CardContent className="p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted-foreground">{titulo}</p>
            <p className="text-3xl font-bold">{valor}</p>
            <div className="flex flex-wrap items-center mt-1">{rodape}</div>
          </div>
          <div className={`w-12 h-12 shrink-0 ${fundo} rounded-lg flex items-center justify-center`}>{icone}</div>
        </div>
      </CardContent>
    </Card>
  );
}

interface TrackingDashboardProps {
  periodo: PeriodoRastreamento;
}

export const TrackingDashboard = ({ periodo }: TrackingDashboardProps) => {
  const { tenantId } = useEscopoDoRastreamento();
  const leituraResumo = useRastreamentoResumo(periodo);
  const { data: resumo, isLoading } = leituraResumo;

  // Superadmin sem Conta escolhida: a consulta não roda (precisa de uma Conta
  // ou Loja). Sem este aviso os cartões ficavam carregando para sempre e a
  // lista dizia "Nenhum contato com origem no período" (checkup T03).
  if (!tenantId) {
    return (
      <EmptyState
        icon={<Store />}
        title="Escolha uma Conta"
        description="O Resumo mostra os números de uma Conta ou Loja. Escolha uma no seletor do topo."
      />
    );
  }

  // O aviso único com "Tentar de novo"; com dado anterior, a releitura que
  // falhou não tira os números da tela (lote E do checkup 2026-12).
  if (falhouSemDado(leituraResumo)) {
    return (
      <Card>
        <CardContent className="p-0">
          <ErroAoCarregar
            oQue="os números do rastreamento"
            erro={leituraResumo.error}
            tentando={leituraResumo.isFetching}
            onTentarDeNovo={() => void leituraResumo.refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  const t = resumo?.totais;
  const ant = resumo?.anterior;
  const todas = !!resumo?.todas_lojas;
  const lojasFilhas = resumo?.lojas.filter((l) => l.tipo !== 'account') ?? [];

  return (
    <div className="space-y-6">
      {todas && (
        <Alert data-testid="aviso-todas-as-lojas">
          <Store className="h-4 w-4" />
          <AlertDescription>
            <strong>Todas as Lojas.</strong>{' '}
            {lojasFilhas.length === 1
              ? 'Os números somam a Conta e a Loja dela.'
              : `Os números somam a Conta e as ${lojasFilhas.length} Lojas dela.`}{' '}
            Para ver uma Loja só, escolha a Loja no seletor do topo.
          </AlertDescription>
        </Alert>
      )}

      {/* Métricas principais. Conversões, Receita e Taxa de conversão saíram em
          2026-12 (checkup, lote C): nada no sistema marca um contato como
          venda, então os três ficavam sempre em zero. As colunas do banco
          continuam lá. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {isLoading || !t || !ant ? (
          [...Array(2)].map((_, i) => <DashboardCardSkeleton key={i} />)
        ) : (
          <>
            <Cartao
              titulo="Contatos com origem rastreada"
              valor={numero.format(t.contatos)}
              icone={<Users className="w-6 h-6 text-info" />}
              fundo="bg-info/10"
              rodape={<Tendencia atual={t.contatos} anterior={ant.contatos} />}
            />
            <Cartao
              titulo="Conversas iniciadas por anúncio"
              valor={numero.format(t.conversas_anuncio)}
              icone={<Megaphone className="w-6 h-6 text-primary" />}
              fundo="bg-primary/10"
              rodape={
                <span className="text-sm text-muted-foreground" data-testid="novos-e-voltaram">
                  {numero.format(t.novos)} novos, {numero.format(t.voltaram)} voltaram
                </span>
              }
            />
          </>
        )}
      </div>

      {todas && resumo && (
        <Card data-testid="quadro-por-loja">
          <CardHeader>
            <CardTitle>Por Loja</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveTable
              ariaLabel="Números por Loja"
              rows={resumo.por_loja}
              rowKey={(l) => l.tenant_id}
              columns={[
                { key: 'loja', header: 'Loja', cell: (l) => nomeDaLoja(resumo.lojas, l.tenant_id), card: 'title' },
                { key: 'contatos', header: 'Contatos', cell: (l) => l.contatos, headClassName: 'text-right', cellClassName: 'text-right' },
                { key: 'anuncio', header: 'Conversas de anúncio', cell: (l) => <span className="font-semibold">{l.conversas_anuncio}</span>, headClassName: 'text-right', cellClassName: 'text-right' },
                { key: 'novos', header: 'Novos', cell: (l) => l.novos, headClassName: 'text-right', cellClassName: 'text-right' },
                { key: 'voltaram', header: 'Voltaram', cell: (l) => l.voltaram, headClassName: 'text-right', cellClassName: 'text-right' },
              ]}
            />
          </CardContent>
        </Card>
      )}

      <AnunciosConversas resumo={resumo} isLoading={isLoading} />

      <TrafficChart data={resumo?.por_dia} isLoading={isLoading} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <SourceBreakdown data={fontesSomadas(resumo?.por_fonte ?? [])} isLoading={isLoading} />
        </div>

        {/* Resultado por fonte, no período */}
        <Card>
          <CardHeader>
            <CardTitle>Resultado por fonte</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <DashboardCardSkeleton />
            ) : (
              <div className="space-y-4">
                {(resumo?.por_fonte ?? []).slice(0, todas ? 8 : 5).map((source) => {
                  const IconComponent = getSourceIcon(source.tipo || 'organic');
                  const colorClass = getSourceColor(source.tipo || 'organic');

                  return (
                    <div key={`${source.tenant_id}|${source.fonte_id ?? 'sem'}`} className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center space-x-3">
                        <div className={`w-8 h-8 shrink-0 ${colorClass} rounded-lg flex items-center justify-center`}>
                          <IconComponent className="w-4 h-4 text-foreground" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-sm break-words">{source.fonte}</p>
                          {todas && resumo && (
                            <p className="text-xs text-muted-foreground">{nomeDaLoja(resumo.lojas, source.tenant_id)}</p>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <Badge variant="outline" className="whitespace-nowrap" data-testid="contatos-da-fonte">
                          {numero.format(source.contatos)} {source.contatos === 1 ? 'contato' : 'contatos'}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
                {(!resumo || resumo.por_fonte.length === 0) && (
                  <EmptyState
                    icon={<Globe />}
                    title="Nenhum contato com origem no período"
                    description="Contatos que chegam por anúncio ou por uma fonte cadastrada aparecem aqui."
                  />
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
