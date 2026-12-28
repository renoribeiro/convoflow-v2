
import { useState } from 'react';
import { PageHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { TrafficSourceConfig } from '@/components/tracking/TrafficSourceConfig';
import { TrackingDashboard } from '@/components/tracking/TrackingDashboard';
import { TrackingFilters } from '@/components/tracking/TrackingFilters';
import { Plus, BarChart3, Target } from 'lucide-react';
import { PERIODO_PADRAO, PeriodoRastreamento, periodoRapido } from '@/lib/rastreamento/resumo';

export default function Tracking() {
  const [activeTab, setActiveTab] = useState('dashboard');
  // Período em dias de Brasília (2026-11-12): o dia vira à meia noite de
  // Brasília em qualquer fuso do computador.
  const [periodo, setPeriodo] = useState<PeriodoRastreamento>(() => periodoRapido(PERIODO_PADRAO));
  // "Nova Fonte" do topo abre o formulário na aba Fontes (antes só trocava de
  // aba e mostrava um aviso). Cada clique soma 1 e a aba abre o formulário.
  const [pedidoNovaFonte, setPedidoNovaFonte] = useState(0);
  // A aba Análises saiu em 2026-12 (checkup T01): nunca carregava e repetia
  // o Resumo com números fixos. Ela nunca teve endereço próprio, então
  // qualquer link antigo para ela abre aqui, no Resumo.
  // O botão "Configurações" do topo saiu em 2026-10-25 (achado 62 do checkup):
  // só mostrava "em desenvolvimento".
  const handleCreateNewSource = () => {
    setActiveTab('sources');
    setPedidoNovaFonte((n) => n + 1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rastreamento de contatos"
        helpKey="page:tracking"
        description="Veja de onde vêm seus contatos e quantos chegam por cada fonte"
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Rastreamento' }
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={handleCreateNewSource}>
              <Plus className="w-4 h-4 mr-2" />
              Nova fonte
            </Button>
          </div>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="flex h-auto w-full flex-wrap justify-start md:grid md:grid-cols-2">
          <TabsTrigger value="dashboard" className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4" />
            Resumo
          </TabsTrigger>
          <TabsTrigger value="sources" className="flex items-center gap-2">
            <Target className="w-4 h-4" />
            Fontes
          </TabsTrigger>
        </TabsList>

        <TabsContent value="dashboard" className="space-y-6">
          <TrackingFilters periodo={periodo} onPeriodoChange={setPeriodo} />
          <TrackingDashboard periodo={periodo} />
        </TabsContent>

        <TabsContent value="sources" className="space-y-6">
          <TrafficSourceConfig pedidoNovaFonte={pedidoNovaFonte} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
