import { comMarca } from '@/lib/marca/atual';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useState, useEffect, useRef } from 'react';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Tables } from '@/integrations/supabase/types';
import { useQuickReplies } from '@/hooks/useQuickReplies';
import { useSupabaseMutation } from '@/hooks/useSupabaseMutation';
import { useToast } from '@/hooks/use-toast';
import { useTenantVariables } from '@/hooks/useTenantVariables';
import { ZoomIn, ZoomOut, Maximize, MousePointerClick } from 'lucide-react';
import { cn } from '@/lib/utils';

import { AutomationAnalytics } from './AutomationAnalytics';
import { StepCard } from './StepCard';
import { FlowConnector } from './FlowConnector';
import { StepConfigPanel, type FonteDeOpcoes, type LeituraQueFalhou } from './StepConfigPanel';
import { BuilderHeader } from './BuilderHeader';
import { EmptyBuilder } from './EmptyBuilder';
import { logger } from '@/lib/logger';
import { conferirTextos } from '@/lib/variaveis/porLugar';
import { useAutomationStats } from './useAutomationStats';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import {
  getCatalogEntry,
  UNKNOWN_ENTRY,
  gatilhosOferecidos,
  limparConfigDoGatilho,
  TEXTO_DO_PASSO_EM_BREVE,
  avisoDoPasso,
  CONTACT_FIELD_OPTIONS,
  OPERATOR_OPTIONS,
  FOLLOWUP_TYPE_NAMES,
  type CatalogEntry,
  type StepCategory,
} from './automationCatalog';
import { validateConfig, validateStep } from './stepValidation';

interface AutomationStep {
  id: string;
  type: 'trigger' | 'condition' | 'action' | 'delay';
  config: Record<string, any>;
  position: { x: number; y: number };
  connections: string[];
}

interface AutomationFlow {
  id?: string;
  name: string;
  description: string;
  active: boolean;
  steps: AutomationStep[];
  trigger_type: string;
  trigger_config: Record<string, any>;
}

interface AutomationBuilderProps {
  flowId?: string;
  onClose: () => void;
}

const TRIGGER_SEL = '__trigger__';

/** Nome em português de uma opção do catálogo (o banco guarda o código). */
const nomeDaOpcao = (opcoes: readonly { id: string; name: string }[], id: unknown): string =>
  opcoes.find((o) => o.id === id)?.name ?? (typeof id === 'string' ? id : '');

/** Resumo curto de um passo/gatilho para o subtítulo do card. */
function summarize(
  entry: CatalogEntry,
  config: Record<string, any>,
  ctx: { funnelStages: { id: string; name: string }[]; quickReplies: { id: string; name: string }[] },
): string {
  const stageName = (id: string) => ctx.funnelStages.find((s) => s.id === id)?.name || '—';
  const respostaName = (id: string) => ctx.quickReplies.find((r) => r.id === id)?.name || '—';
  switch (entry.key) {
    case 'send_message':
      return config.custom_message?.trim() || (config.quick_reply_id ? `Resposta rápida: ${respostaName(config.quick_reply_id)}` : '');
    case 'add_tag':
      return config.tag_name ? `Etiqueta: ${config.tag_name}` : '';
    case 'update_contact':
      return config.value ? `${config.field === 'custom' ? config.custom_key : nomeDaOpcao(CONTACT_FIELD_OPTIONS, config.field) || 'campo'} = ${config.value}` : '';
    case 'change_funnel_stage':
      return config.stage_id ? `Para: ${stageName(config.stage_id)}` : '';
    case 'schedule_followup':
      return config.delay_hours ? `${nomeDaOpcao(FOLLOWUP_TYPE_NAMES, config.followup_type || 'whatsapp')} em ${config.delay_hours} h` : '';
    case 'delay':
      return TEXTO_DO_PASSO_EM_BREVE;
    case 'variable_condition':
      return config.variable ? `{${config.variable}} ${nomeDaOpcao(OPERATOR_OPTIONS, config.operator)} ${config.value || ''}`.trim() : '';
    case 'contact_has_tag':
      return config.tag_name ? `Tem a etiqueta: ${config.tag_name}` : '';
    case 'contact_in_stage':
      return config.stage_id ? `Em: ${stageName(config.stage_id)}` : '';
    case 'message_contains':
      return Array.isArray(config.keywords) && config.keywords.length ? config.keywords.join(', ') : '';
    case 'variable_captured':
      return config.variable_name ? `Quando {${config.variable_name}} for capturada` : '';
    case 'message_received':
      return Array.isArray(config.keywords) && config.keywords.length ? `Palavras: ${config.keywords.join(', ')}` : 'Qualquer mensagem';
    case 'funnel_stage_changed':
      return config.to_stage ? `→ ${stageName(config.to_stage)}` : '';
    default:
      return '';
  }
}

/** Os textos que o cliente recebe numa automação (mensagem, follow up, valor gravado, etiqueta). */
function textosDaAutomacao(steps: AutomationStep[]): string[] {
  return steps.flatMap((s) =>
    ['custom_message', 'message', 'value', 'tag_name']
      .filter((k) => s.type === 'action' && typeof s.config?.[k] === 'string')
      .map((k) => s.config[k] as string),
  );
}

/** O fluxo sem o id, para comparar o que está na tela com o que está salvo. */
function semId(f: AutomationFlow) {
  return { name: f.name, description: f.description, active: f.active, steps: f.steps, trigger_type: f.trigger_type, trigger_config: f.trigger_config };
}

export const AutomationBuilder = ({ flowId, onClose }: AutomationBuilderProps) => {
  const [flow, setFlow] = useState<AutomationFlow>({
    name: '',
    description: '',
    active: false,
    steps: [],
    trigger_type: '',
    trigger_config: {},
  });
  // O que está salvo (ou o fluxo vazio, ao criar). "Fechar" só pergunta se o
  // fluxo mudou desde então (achado 86 do checkup: fechava e perdia tudo).
  const salvo = useRef<string>(JSON.stringify({ name: '', description: '', active: false, steps: [], trigger_type: '', trigger_config: {} }));
  const [perguntarSaida, setPerguntarSaida] = useState(false);
  // Excluir etapa pede confirmação, e a lixeira fica sempre visível (achado 89).
  const [etapaParaExcluir, setEtapaParaExcluir] = useState<string | null>(null);
  const [selectedStep, setSelectedStep] = useState<string | null>(null);
  const [attemptedSave, setAttemptedSave] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [showHistory, setShowHistory] = useState(false);

  const { toast } = useToast();
  const variaveis = useTenantVariables();
  const { customVariables } = variaveis;
  const { byFlow } = useAutomationStats();

  const leituraDoFluxo = useSupabaseQuery({
    table: 'automation_flows',
    queryKey: ['automation-flow', flowId],
    select: '*',
    filters: flowId ? [{ column: 'id', operator: 'eq', value: flowId }] : [],
    enabled: !!flowId,
  });
  const existingFlowData = leituraDoFluxo.data;

  // Mesma fonte do popover do compositor e da aba de Configurações: uma resposta
  // criada em qualquer um dos três aparece aqui sem recarregar a página.
  const respostas = useQuickReplies();
  const { quickReplies } = respostas;

  const leituraEtapas = useSupabaseQuery({
    table: 'funnel_stages',
    queryKey: ['funnel-stages'],
    select: 'id, name, color',
    // Select de texto livre: a linha vem de Tables<>, conferida com o banco.
  }) as unknown as UseQueryResult<Pick<Tables<'funnel_stages'>, 'id' | 'name' | 'color'>[]>;
  const funnelStages = leituraEtapas.data ?? [];

  const saveFlowMutation = useSupabaseMutation({
    table: 'automation_flows',
    operation: flowId ? 'update' : 'insert',
    invalidateQueries: [['automation-flows']],
    successMessage: flowId ? 'Automação salva' : 'Automação criada',
  });

  // Carregar fluxo existente (ao editar) — tolera jsonb legado salvo como string.
  useEffect(() => {
    const row = existingFlowData?.[0] as Record<string, any> | undefined;
    if (!row) return;
    const parseJson = <T,>(value: unknown, fallback: T): T => {
      if (value == null) return fallback;
      if (typeof value === 'string') {
        try { return JSON.parse(value) as T; } catch { return fallback; }
      }
      return value as T;
    };
    const carregado = {
      id: row.id,
      name: row.name ?? '',
      description: row.description ?? '',
      active: !!row.active,
      trigger_type: row.trigger_type ?? '',
      trigger_config: parseJson<Record<string, any>>(row.trigger_config, {}),
      steps: parseJson<AutomationStep[]>(row.steps, []),
    };
    salvo.current = JSON.stringify(semId(carregado));
    setFlow(carregado);
  }, [existingFlowData]);

  const alterado = JSON.stringify(semId(flow)) !== salvo.current;
  const fechar = () => (alterado ? setPerguntarSaida(true) : onClose());

  // ---- mutações de estado ----
  const updateStepConfig = (stepId: string, key: string, value: any) => {
    setFlow((prev) => ({
      ...prev,
      steps: prev.steps.map((s) => (s.id === stepId ? { ...s, config: { ...s.config, [key]: value } } : s)),
    }));
  };

  const setStepSubtype = (stepId: string, subtype: string) => {
    const entry = getCatalogEntry(subtype);
    setFlow((prev) => ({
      ...prev,
      steps: prev.steps.map((s) =>
        s.id === stepId
          ? { ...s, type: (entry?.category ?? s.type) as AutomationStep['type'], config: { ...s.config, type: subtype } }
          : s,
      ),
    }));
  };

  const handleInsert = (index: number, subtype: string) => {
    const entry = getCatalogEntry(subtype);
    if (!entry) return;
    const newStep: AutomationStep = {
      id: `step_${Date.now()}`,
      type: entry.category as AutomationStep['type'],
      config: { type: subtype },
      position: { x: 0, y: 0 },
      connections: [],
    };
    setFlow((prev) => {
      const steps = [...prev.steps];
      steps.splice(index, 0, newStep);
      return { ...prev, steps };
    });
    setSelectedStep(newStep.id);
  };

  const removeStep = (stepId: string) => {
    setFlow((prev) => ({ ...prev, steps: prev.steps.filter((s) => s.id !== stepId) }));
    if (selectedStep === stepId) setSelectedStep(null);
  };

  const handleTriggerChange = (triggerType: string) => {
    setFlow((prev) => ({ ...prev, trigger_type: triggerType, trigger_config: {} }));
    setSelectedStep(TRIGGER_SEL);
  };

  const handleSave = async () => {
    try {
      setAttemptedSave(true);
      const missing: string[] = [];
      if (!flow.name.trim()) missing.push('dê um nome à automação');
      if (!flow.trigger_type) missing.push('escolha um gatilho');
      if (flow.steps.length === 0) missing.push('adicione pelo menos um passo');
      // Automação ATIVA com etapa "Incompleto" rodaria pela metade (achado 86):
      // salvar como inativa continua permitido, para terminar depois.
      if (flow.active && flow.steps.some((s) => !validateStep(s).complete)) {
        missing.push('complete os passos marcados como "Incompleto" ou deixe a automação inativa');
      }
      const variaveisFora = conferirTextos(textosDaAutomacao(flow.steps), 'automacao', [
        ...customVariables,
        ...flow.steps.map((s) => s.config?.custom_key).filter((k): k is string => typeof k === 'string' && !!k),
      ]);
      if (variaveisFora.mensagem) {
        toast({ title: 'Confira as variáveis dos textos', description: variaveisFora.mensagem });
      }
      if (missing.length > 0) {
        toast({ title: 'Faltou preencher', description: `Para salvar: ${missing.join('; ')}.`, variant: 'destructive' });
        return;
      }

      const dataToSave = {
        name: flow.name.trim(),
        description: flow.description || '',
        active: flow.active,
        trigger_type: flow.trigger_type,
        steps: flow.steps,
        trigger_config: limparConfigDoGatilho(flow.trigger_type, flow.trigger_config),
      };

      if (flowId) {
        await saveFlowMutation.mutateAsync({ data: dataToSave, options: { filter: { column: 'id', operator: 'eq', value: flowId } } });
      } else {
        await saveFlowMutation.mutateAsync({ data: dataToSave });
      }
      onClose();
    } catch (error: any) {
      logger.error('Erro ao salvar automação', { error: error?.message });
      toast({ title: 'Não foi possível salvar a automação', description: comMarca('Tente de novo em instantes. Se continuar, fale com o suporte do ConvoFlow.'), variant: 'destructive' });
    }
  };

  // ---- dados derivados ----
  const triggerEntry = getCatalogEntry(flow.trigger_type);
  const ctx = { funnelStages, quickReplies };
  // Listas de escolha que não carregaram: o campo diz isso (lote E do checkup).
  const listasQueFalharam: Partial<Record<FonteDeOpcoes, LeituraQueFalhou>> = {};
  if (falhouSemDado(leituraEtapas)) {
    listasQueFalharam.funnelStages = { tentarDeNovo: () => void leituraEtapas.refetch(), tentando: leituraEtapas.isFetching };
  }
  if (respostas.falhou) listasQueFalharam.quickReplies = { tentarDeNovo: respostas.tentarDeNovo, tentando: respostas.tentando };
  if (variaveis.falhou) listasQueFalharam.variaveis = { tentarDeNovo: variaveis.tentarDeNovo, tentando: variaveis.tentando };
  const stat = flowId ? byFlow.get(flowId) : undefined;

  // painel: gatilho ou etapa selecionada
  const selectedStepObj = selectedStep && selectedStep !== TRIGGER_SEL ? flow.steps.find((s) => s.id === selectedStep) : null;
  const selectedEntry =
    selectedStep === TRIGGER_SEL
      ? triggerEntry
      : selectedStepObj
        ? getCatalogEntry(selectedStepObj.config.type) ?? UNKNOWN_ENTRY
        : null;

  const renderPanel = () => {
    if (selectedStep === TRIGGER_SEL && triggerEntry) {
      return (
        <div className="flex h-full flex-col">
          <div className="border-b p-3">
            <Label className="text-xs">Tipo de gatilho</Label>
            <Select value={flow.trigger_type} onValueChange={handleTriggerChange}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                {gatilhosOferecidos(flow.trigger_type).map((t) => (
                  <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1 overflow-hidden">
            <StepConfigPanel
              entry={triggerEntry}
              config={flow.trigger_config}
              onChange={(key, value) => setFlow((prev) => ({ ...prev, trigger_config: { ...prev.trigger_config, [key]: value } }))}
              funnelStages={funnelStages}
              quickReplies={quickReplies}
              customVariables={customVariables}
              attemptedSave={attemptedSave}
              listasQueFalharam={listasQueFalharam}
            />
          </div>
        </div>
      );
    }
    if (selectedStepObj && selectedEntry) {
      return (
        <StepConfigPanel
          entry={selectedEntry}
          config={selectedStepObj.config}
          onChange={(key, value) => updateStepConfig(selectedStepObj.id, key, value)}
          onChangeType={(subtype) => setStepSubtype(selectedStepObj.id, subtype)}
          gatilho={flow.trigger_type}
          funnelStages={funnelStages}
          quickReplies={quickReplies}
          customVariables={customVariables}
          attemptedSave={attemptedSave}
          listasQueFalharam={listasQueFalharam}
        />
      );
    }
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
        <MousePointerClick className="h-6 w-6 opacity-50" />
        <p>Clique no gatilho ou num passo para configurar.</p>
      </div>
    );
  };

  // Editando: enquanto a automação não chega, nada de desenho vazio com
  // Salvar; se a leitura falhou, só o aviso e Voltar. Salvar por cima de um
  // desenho vazio apagaria os passos que existem (lote E do checkup 2026-12).
  if (flowId && existingFlowData === undefined) {
    return (
      <div className="flex h-[calc(100vh-7rem)] flex-col gap-3">
        <div className="flex justify-end">
          <Button variant="outline" size="sm" onClick={onClose}>Voltar</Button>
        </div>
        <div className="flex flex-1 items-start justify-center rounded-xl border">
          {leituraDoFluxo.isError ? (
            <ErroAoCarregar
              oQue="esta automação"
              erro={leituraDoFluxo.error}
              tentando={leituraDoFluxo.isFetching}
              onTentarDeNovo={() => void leituraDoFluxo.refetch()}
            />
          ) : (
            <p className="py-16 text-sm text-muted-foreground">Carregando a automação…</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-7rem)] flex-col gap-3">
      <BuilderHeader
        name={flow.name}
        onNameChange={(v) => setFlow((p) => ({ ...p, name: v }))}
        nameInvalid={attemptedSave && !flow.name.trim()}
        active={flow.active}
        onActiveChange={(v) => setFlow((p) => ({ ...p, active: v }))}
        stat={stat}
        onSave={handleSave}
        saving={saveFlowMutation.isPending}
        onClose={fechar}
        onHistory={() => (flowId ? setShowHistory(true) : toast({ title: 'Salve a automação primeiro', description: 'O histórico aparece depois que a automação é salva.' }))}
      />

      <div className="flex flex-1 flex-col gap-3 overflow-hidden lg:flex-row">
        {/* Canvas */}
        {/* data-rodape-fixo: a borda de baixo do desenho fica dentro da janela (e2e/visual.spec.ts). */}
        <div className="relative flex-1 overflow-auto rounded-xl border bg-muted/20 bg-dot-thick-neutral-300 dark:bg-dot-thick-neutral-800" data-rodape-fixo>
          {!flow.trigger_type ? (
            <EmptyBuilder onPick={handleTriggerChange} />
          ) : (
            <div className="origin-top transition-transform" style={{ transform: `scale(${zoom})` }}>
              <div className="flex flex-col items-center gap-0 py-8">
                {/* Gatilho */}
                {triggerEntry && (
                  <StepCard
                    isTrigger
                    category="trigger"
                    Icon={triggerEntry.Icon}
                    title={triggerEntry.label}
                    subtitle={summarize(triggerEntry, flow.trigger_config, ctx) || triggerEntry.description}
                    status={validateConfig(triggerEntry, flow.trigger_config).complete ? 'complete' : 'incomplete'}
                    selected={selectedStep === TRIGGER_SEL}
                    onClick={() => setSelectedStep(TRIGGER_SEL)}
                  />
                )}

                {/* Etapas */}
                {flow.steps.map((step, i) => {
                  const entry = getCatalogEntry(step.config.type) ?? UNKNOWN_ENTRY;
                  const v = validateStep(step);
                  return (
                    <div key={step.id} className="flex flex-col items-center">
                      <FlowConnector active={flow.active} gatilho={flow.trigger_type} onInsert={(sub) => handleInsert(i, sub)} />
                      <StepCard
                        category={(entry.category as StepCategory) ?? 'action'}
                        Icon={entry.Icon}
                        title={entry.label}
                        subtitle={summarize(entry, step.config, ctx) || entry.description}
                        status={v.complete ? 'complete' : 'incomplete'}
                        selected={selectedStep === step.id}
                        onClick={() => setSelectedStep(step.id)}
                        onDelete={() => setEtapaParaExcluir(step.id)}
                      />
                    </div>
                  );
                })}

                {/* Conector final (adicionar etapa) */}
                <FlowConnector active={flow.active} gatilho={flow.trigger_type} onInsert={(sub) => handleInsert(flow.steps.length, sub)} />
              </div>
            </div>
          )}

          {/* Controles de zoom */}
          {flow.trigger_type && (
            <div className="absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-lg border bg-background shadow-sm">
              <button className="p-1.5 hover:bg-muted" title="Aproximar" aria-label="Aproximar" onClick={() => setZoom((z) => Math.min(1.3, +(z + 0.1).toFixed(2)))}>
                <ZoomIn className="h-4 w-4" />
              </button>
              <button className="p-1.5 hover:bg-muted" title="Resetar zoom" aria-label="Resetar zoom" onClick={() => setZoom(1)}>
                <Maximize className="h-4 w-4" />
              </button>
              <button className="p-1.5 hover:bg-muted" title="Afastar" aria-label="Afastar" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.1).toFixed(2)))}>
                <ZoomOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Painel lateral */}
        <aside className="shrink-0 overflow-hidden rounded-xl border bg-card lg:w-80">
          {renderPanel()}
        </aside>
      </div>

      {/* Histórico */}
      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent className="max-h-[85vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Histórico de execuções</DialogTitle>
          </DialogHeader>
          {flowId && <AutomationAnalytics flowId={flowId} />}
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        isOpen={perguntarSaida}
        onClose={() => setPerguntarSaida(false)}
        onConfirm={onClose}
        title="Sair sem salvar?"
        description='As mudanças desta automação desde a última vez que você salvou se perdem. Para guardar, clique em "Salvar" antes de fechar.'
        confirmText="Sair sem salvar"
        cancelText="Continuar editando"
        variant="destructive"
      />

      <ConfirmationDialog
        isOpen={!!etapaParaExcluir}
        onClose={() => setEtapaParaExcluir(null)}
        onConfirm={() => {
          if (etapaParaExcluir) removeStep(etapaParaExcluir);
        }}
        title={`Excluir a etapa "${(() => {
          const etapa = flow.steps.find((s) => s.id === etapaParaExcluir);
          const entrada = etapa ? getCatalogEntry((etapa.config as { type?: string })?.type ?? '') : null;
          return entrada?.label ?? 'desta automação';
        })()}"?`}
        description='A etapa sai da automação, com o que estava configurada nela. Nada é gravado até você clicar em "Salvar".'
        reversivel
        comoDesfazer="feche sem salvar, e a automação volta como estava salva."
        confirmText="Excluir etapa"
        variant="destructive"
      />
    </div>
  );
};
