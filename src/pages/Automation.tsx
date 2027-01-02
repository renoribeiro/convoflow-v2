import { comMarca } from '@/lib/marca/atual';
import { useMemo, useState } from 'react';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import type { UseQueryResult } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ResponsiveTable, type ResponsiveColumn } from '@/components/shared/ResponsiveTable';
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery';
import { useSupabaseMutation } from '@/hooks/useSupabaseMutation';
import { useToast } from '@/hooks/use-toast';
import { AutomationBuilder } from '@/components/automation/AutomationBuilder';
import { AutomacoesProntas } from '@/components/automation/AutomacoesProntas';
import { PageHeader } from '@/components/shared/PageHeader';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { getCatalogEntry, CATEGORY_STYLES } from '@/components/automation/automationCatalog';
import { useAutomationStats, relativeTime, JANELA_DE_ERROS_DIAS, type FlowStat } from '@/components/automation/useAutomationStats';
import { faltaParaAtivar } from '@/components/automation/stepValidation';
import { cn } from '@/lib/utils';
import {
  Workflow,
  Plus,
  Play,
  Pause,
  Edit,
  Trash2,
  Copy,
  Search,
  Settings,
  TrendingUp,
  LayoutGrid,
  List,
  Activity,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

interface AutomationFlow {
  id: string;
  name: string;
  description: string;
  active: boolean;
  trigger_type: string;
  trigger_config: any;
  steps: any;
  created_at: string;
  updated_at: string;
}

type SortKey = 'updated' | 'name' | 'executions';

const Automation = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const [filterTrigger, setFilterTrigger] = useState<string>('all');
  const [sortKey, setSortKey] = useState<SortKey>('updated');
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingFlow, setEditingFlow] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AutomationFlow | null>(null);

  const { toast } = useToast();
  const estatisticas = useAutomationStats();
  const { byFlow } = estatisticas;
  // Execuções que não carregaram aparecem como "—", nunca 0 (lote E do checkup).
  const execucoes = (id: string) => (estatisticas.falhou ? '—' : byFlow.get(id)?.executions ?? 0);

  const leituraFluxos = useSupabaseQuery({
    table: 'automation_flows',
    queryKey: ['automation-flows'],
    select: 'id, name, description, active, trigger_type, trigger_config, steps, created_at, updated_at',
    // O select é texto livre: o tipo da linha vem da interface acima, conferida
    // coluna por coluna com o banco de produção.
  }) as unknown as UseQueryResult<AutomationFlow[]>;
  const { data: flows = [], isLoading } = leituraFluxos;
  const fluxosFalharam = falhouSemDado(leituraFluxos);

  const deleteFlowMutation = useSupabaseMutation({
    table: 'automation_flows',
    operation: 'delete',
    invalidateQueries: [['automation-flows']],
    successMessage: 'Automação excluída com sucesso!',
    semLinhaMessage: 'Nada foi excluído: esta automação já não está nesta Loja, ou você não tem permissão para excluí-la. Atualize a página e confira.',
  });
  const toggleFlowMutation = useSupabaseMutation({ table: 'automation_flows', operation: 'update', invalidateQueries: [['automation-flows']], successMessage: 'Situação da automação atualizada!' });
  const duplicateFlowMutation = useSupabaseMutation({ table: 'automation_flows', operation: 'insert', invalidateQueries: [['automation-flows']], successMessage: 'Automação duplicada com sucesso!' });

  const triggerTypesPresent = useMemo(
    () => Array.from(new Set(flows.map((f) => f.trigger_type).filter(Boolean))),
    [flows],
  );

  const visibleFlows = useMemo(() => {
    const filtered = flows.filter((flow) => {
      const matchesSearch =
        flow.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        flow.description?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus =
        filterStatus === 'all' || (filterStatus === 'active' && flow.active) || (filterStatus === 'inactive' && !flow.active);
      const matchesTrigger = filterTrigger === 'all' || flow.trigger_type === filterTrigger;
      return matchesSearch && matchesStatus && matchesTrigger;
    });
    return filtered.sort((a, b) => {
      if (sortKey === 'name') return a.name.localeCompare(b.name);
      if (sortKey === 'executions') return (byFlow.get(b.id)?.executions ?? 0) - (byFlow.get(a.id)?.executions ?? 0);
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
  }, [flows, searchTerm, filterStatus, filterTrigger, sortKey, byFlow]);

  const handleDeleteFlow = async () => {
    if (!deleteTarget) return;
    try {
      await deleteFlowMutation.mutateAsync({ data: deleteTarget.id, options: { filter: { column: 'id', operator: 'eq', value: deleteTarget.id } } } as any);
      setDeleteTarget(null);
    } catch {
      // O aviso já saiu do useSupabaseMutation, com o motivo certo (inclusive
      // "Nada foi excluído"). Um segundo aviso aqui dizia "Tente de novo".
    }
  };

  const handleToggleFlow = async (flowId: string, currentStatus: boolean) => {
    // Ligar uma automação incompleta a faria rodar pela metade: a mesma conta do
    // construtor, e a tela diz o que falta.
    if (!currentStatus) {
      const flow = flows.find((f) => f.id === flowId);
      const falta = flow ? faltaParaAtivar(flow) : [];
      if (falta.length > 0) {
        toast({
          title: 'Ainda não dá para ativar esta automação',
          description: `Falta completar: ${falta.join('; ')}. Abra a automação, complete e ative de novo.`,
          variant: 'destructive',
        });
        return;
      }
    }
    try {
      await toggleFlowMutation.mutateAsync({ data: { active: !currentStatus }, options: { filter: { column: 'id', operator: 'eq', value: flowId } } });
    } catch {
      toast({ title: 'Não foi possível ligar ou desligar a automação', description: 'Tente de novo em instantes.', variant: 'destructive' });
    }
  };

  const handleDuplicateFlow = async (flow: AutomationFlow) => {
    try {
      await duplicateFlowMutation.mutateAsync({
        data: { name: `${flow.name} (Cópia)`, description: flow.description, active: false, trigger_type: flow.trigger_type, trigger_config: flow.trigger_config, steps: flow.steps },
      });
    } catch {
      toast({ title: 'Não foi possível duplicar a automação', description: 'Tente de novo em instantes.', variant: 'destructive' });
    }
  };

  const getStepsCount = (steps: any) => {
    try {
      const parsed = typeof steps === 'string' ? JSON.parse(steps) : steps;
      return Array.isArray(parsed) ? parsed.length : 0;
    } catch {
      return 0;
    }
  };

  const openEdit = (id: string) => { setEditingFlow(id); setShowBuilder(true); };

  const totalFlows = flows.length;
  const activeFlows = flows.filter((f) => f.active).length;
  const inactiveFlows = totalFlows - activeFlows;
  const overallSuccess = useMemo(() => {
    let exec = 0, ok = 0;
    byFlow.forEach((s) => { exec += s.executions; ok += s.completed; });
    if (estatisticas.falhou) return '—';
    return exec > 0 ? `${Math.round((ok / exec) * 100)}%` : '--';
  }, [byFlow, estatisticas.falhou]);

  const statusBadge = (flow: AutomationFlow, stat?: FlowStat) => {
    if (!flow.active) return <Badge variant="secondary" className="text-xs">Inativo</Badge>;
    if (stat && stat.failedRecent > 0) {
      return (
        <Badge
          title={`Teve falha nos últimos ${JANELA_DE_ERROS_DIAS} dias`}
          className="bg-destructive/10 text-destructive text-xs hover:bg-destructive/10"
        >
          Com erros ({JANELA_DE_ERROS_DIAS} dias)
        </Badge>
      );
    }
    return <Badge className="bg-success/10 text-success text-xs hover:bg-success/10">Ativo</Badge>;
  };

  if (showBuilder) {
    return <AutomationBuilder flowId={editingFlow || undefined} onClose={() => { setShowBuilder(false); setEditingFlow(null); }} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Automação"
        helpKey="page:automation"
        description={comMarca("Ações que o ConvoFlow faz sozinho quando algo acontece: mandar mensagem, mudar de etapa, agendar follow up")}
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Automação' }]}
        actions={<Button size="sm" onClick={() => setShowBuilder(true)}><Plus className="h-4 w-4 mr-2" />Nova automação</Button>}
      />

      {/* Automações prontas: por Loja, fixas no topo (2026-11-23) */}
      <AutomacoesProntas fluxos={flows} />

      {fluxosFalharam ? (
        <Card>
          <CardContent className="p-0">
            <ErroAoCarregar
              oQue="as automações desta Loja"
              erro={leituraFluxos.error}
              tentando={leituraFluxos.isFetching}
              onTentarDeNovo={() => void leituraFluxos.refetch()}
            />
          </CardContent>
        </Card>
      ) : (
      <>
      {/* Métricas */}
      <div className="grid gap-4 md:grid-cols-4">
        {[
          { title: 'Total de automações', value: totalFlows, icon: Workflow, color: 'text-muted-foreground', hint: 'Automações criadas' },
          { title: 'Ativas', value: activeFlows, icon: Play, color: 'text-success', hint: 'Rodando sozinhas' },
          { title: 'Inativas', value: inactiveFlows, icon: Pause, color: 'text-warning', hint: 'Pausadas ou em configuração' },
          { title: 'Taxa de Sucesso', value: overallSuccess, icon: TrendingUp, color: 'text-info', hint: 'Execuções bem-sucedidas' },
        ].map((m) => (
          <Card key={m.title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{m.title}</CardTitle>
              <m.icon className={cn('h-4 w-4', m.color)} />
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <Skeleton className="h-8 w-12" />
              ) : (
                <div className={cn('text-2xl font-bold', m.title !== 'Total de automações' && m.color)}>{m.value}</div>
              )}
              <p className="text-xs text-muted-foreground">{m.hint}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Toolbar */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar automações..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-10" />
          </div>

          <div className="flex items-center gap-1 rounded-md border p-0.5">
            {(['all', 'active', 'inactive'] as const).map((status) => (
              <Button key={status} variant={filterStatus === status ? 'default' : 'ghost'} size="sm" className="h-7" onClick={() => setFilterStatus(status)}>
                {status === 'all' ? 'Todos' : status === 'active' ? 'Ativos' : 'Inativos'}
              </Button>
            ))}
          </div>

          <Select value={filterTrigger} onValueChange={setFilterTrigger}>
            <SelectTrigger className="w-44" aria-label="Filtrar por gatilho"><SelectValue placeholder="Gatilho" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os gatilhos</SelectItem>
              {triggerTypesPresent.map((t) => (
                <SelectItem key={t} value={t}>{getCatalogEntry(t)?.label || t}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
            <SelectTrigger className="w-44" aria-label="Ordenar"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="updated">Mais recentes</SelectItem>
              <SelectItem value="name">Nome (A a Z)</SelectItem>
              <SelectItem value="executions">Mais execuções</SelectItem>
            </SelectContent>
          </Select>

          <div className="flex items-center gap-1 rounded-md border p-0.5">
            <Button variant={view === 'cards' ? 'default' : 'ghost'} size="icon" className="h-7 w-7" title="Cards" aria-label="Ver em cards" onClick={() => setView('cards')}><LayoutGrid className="h-4 w-4" /></Button>
            <Button variant={view === 'table' ? 'default' : 'ghost'} size="icon" className="h-7 w-7" title="Tabela" aria-label="Ver em tabela" onClick={() => setView('table')}><List className="h-4 w-4" /></Button>
          </div>
        </CardContent>
      </Card>

      {estatisticas.falhou && flows.length > 0 && (
        <Card>
          <CardContent className="p-4">
            <ErroAoCarregar
              cartao
              oQue="as execuções"
              titulo="Não foi possível carregar as execuções. Execuções e sucesso aparecem como —."
              tentando={estatisticas.tentando}
              onTentarDeNovo={estatisticas.tentarDeNovo}
            />
          </CardContent>
        </Card>
      )}

      {/* Conteúdo */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}><CardHeader><Skeleton className="h-5 w-3/4 rounded" /><Skeleton className="h-4 w-1/2 rounded" /></CardHeader><CardContent><Skeleton className="h-4 w-full rounded" /></CardContent></Card>
          ))}
        </div>
      ) : visibleFlows.length === 0 ? (
        <Card>
          <CardContent className="py-0">
            <EmptyState
              icon={<Workflow className="h-10 w-10" />}
              title={searchTerm || filterStatus !== 'all' || filterTrigger !== 'all' ? 'Nenhuma automação encontrada' : 'Nenhuma automação criada ainda'}
              description={searchTerm || filterStatus !== 'all' || filterTrigger !== 'all' ? 'Tente mudar os filtros' : comMarca('Comece por um gatilho (por exemplo, mudança de etapa) e diga o que o ConvoFlow faz sozinho quando ele acontecer.')}
              action={!searchTerm && filterStatus === 'all' && filterTrigger === 'all' ? { label: 'Criar a primeira automação', onClick: () => setShowBuilder(true), icon: <Plus className="h-4 w-4 mr-2" /> } : undefined}
            />
          </CardContent>
        </Card>
      ) : view === 'cards' ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleFlows.map((flow) => {
            const entry = getCatalogEntry(flow.trigger_type);
            const Icon = entry?.Icon ?? Settings;
            const stat = byFlow.get(flow.id);
            const stepsCount = getStepsCount(flow.steps);
            const s = CATEGORY_STYLES.trigger;
            return (
              <Card key={flow.id} className="group transition-shadow hover:shadow-md">
                <CardHeader className="pb-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full" style={s.pintura.cheio}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <CardTitle className="truncate text-sm font-semibold">{flow.name}</CardTitle>
                        {statusBadge(flow, stat)}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{entry?.label || 'Personalizado'}</p>
                    </div>
                  </div>
                  {flow.description && <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">{flow.description}</p>}
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-md bg-muted/50 py-1.5">
                      <p className="text-sm font-semibold">{stepsCount}</p>
                      <p className="text-[10px] text-muted-foreground">etapas</p>
                    </div>
                    <div className="rounded-md bg-muted/50 py-1.5">
                      <p className="text-sm font-semibold">{execucoes(flow.id)}</p>
                      <p className="text-[10px] text-muted-foreground">execuções (30 dias)</p>
                    </div>
                    <div className="rounded-md bg-muted/50 py-1.5">
                      <p className="text-sm font-semibold">{estatisticas.falhou ? '—' : stat && stat.executions > 0 ? `${stat.successRate}%` : '--'}</p>
                      <p className="text-[10px] text-muted-foreground">sucesso (30 dias)</p>
                    </div>
                  </div>
                  <p className="text-[10px] text-muted-foreground">Última execução: {estatisticas.falhou ? 'não carregou' : relativeTime(stat?.lastRun ?? null)}</p>

                  <Separator />

                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Editar" onClick={() => openEdit(flow.id)}><Edit className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" title="Duplicar" onClick={() => handleDuplicateFlow(flow)} disabled={duplicateFlowMutation.isPending}><Copy className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7 hover:bg-destructive/10 hover:text-destructive" title="Excluir" onClick={() => setDeleteTarget(flow)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                    <Button size="sm" variant={flow.active ? 'outline' : 'default'} className="h-7 text-xs" onClick={() => handleToggleFlow(flow.id, flow.active)} disabled={toggleFlowMutation.isPending}>
                      {flow.active ? <><Pause className="mr-1 h-3 w-3" /> Pausar</> : <><Play className="mr-1 h-3 w-3" /> Ativar</>}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="p-0">
            {/* Cartão no celular: nome + gatilho lideram, status vira chip,
                as quatro métricas viram campos e as ações ficam no canto. */}
            <ResponsiveTable
              ariaLabel="Automações"
              rows={visibleFlows as unknown as AutomationFlow[]}
              rowKey={(flow) => flow.id}
              onRowClick={(flow) => openEdit(flow.id)}
              actionsHeader="Ações"
              columns={[
                {
                  key: 'fluxo',
                  header: 'Automação',
                  card: 'title',
                  cell: (flow) => {
                    const entry = getCatalogEntry(flow.trigger_type);
                    const Icon = entry?.Icon ?? Settings;
                    const s = CATEGORY_STYLES.trigger;
                    return (
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full" style={s.pintura.cheio}><Icon className="h-4 w-4" /></div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">{flow.name}</p>
                          <p className="text-xs text-muted-foreground">{entry?.label || 'Personalizado'}</p>
                        </div>
                      </div>
                    );
                  },
                },
                { key: 'status', header: 'Status', card: 'badge', cell: (flow) => statusBadge(flow, byFlow.get(flow.id)) },
                { key: 'etapas', header: 'Etapas', headClassName: 'text-center', cellClassName: 'text-center text-sm', cell: (flow) => getStepsCount(flow.steps) },
                {
                  key: 'execucoes',
                  header: 'Execuções (30 dias)',
                  headClassName: 'text-center',
                  cellClassName: 'text-center text-sm',
                  cell: (flow) => <span className="inline-flex items-center gap-1"><Activity className="h-3 w-3 text-muted-foreground" />{execucoes(flow.id)}</span>,
                },
                {
                  key: 'sucesso',
                  header: 'Sucesso (30 dias)',
                  headClassName: 'text-center',
                  cellClassName: 'text-center text-sm',
                  cell: (flow) => {
                    const stat = byFlow.get(flow.id);
                    if (estatisticas.falhou) return <span className="text-muted-foreground">—</span>;
                    return stat && stat.executions > 0 ? (
                      <span className={cn('inline-flex items-center gap-1', stat.failed > 0 ? 'text-warning' : 'text-success')}>
                        {stat.failed > 0 ? <AlertTriangle className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}{stat.successRate}%
                      </span>
                    ) : <span className="text-muted-foreground">--</span>;
                  },
                },
                { key: 'ultima', header: 'Última', cellClassName: 'text-sm text-muted-foreground', cell: (flow) => (estatisticas.falhou ? 'não carregou' : relativeTime(byFlow.get(flow.id)?.lastRun ?? null)) },
              ]}
              actions={(flow) => (
                <div className="flex items-center justify-end gap-1">
                  <Button size="icon" variant="ghost" className="h-7 w-7" title="Editar" aria-label="Editar" onClick={() => openEdit(flow.id)}><Edit className="h-3.5 w-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" title="Duplicar" aria-label="Duplicar" onClick={() => handleDuplicateFlow(flow)}><Copy className="h-3.5 w-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7 hover:bg-destructive/10 hover:text-destructive" title="Excluir" aria-label="Excluir" onClick={() => setDeleteTarget(flow)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" title={flow.active ? 'Pausar' : 'Ativar'} aria-label={flow.active ? 'Pausar' : 'Ativar'} onClick={() => handleToggleFlow(flow.id, flow.active)}>
                    {flow.active ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  </Button>
                </div>
              )}
            />
          </CardContent>
        </Card>
      )}
      </>
      )}

      <ConfirmationDialog
        isOpen={deleteTarget !== null}
        onConfirm={handleDeleteFlow}
        onClose={() => setDeleteTarget(null)}
        title="Excluir automação"
        description={`A automação "${deleteTarget?.name}" para de rodar e é apagada. Isso não pode ser desfeito.`}
        confirmText="Excluir"
        cancelText="Cancelar"
        variant="destructive"
        isLoading={deleteFlowMutation.isPending}
      />
    </div>
  );
};

export default Automation;
