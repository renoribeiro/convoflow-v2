/**
 * Painel de configuração de um gatilho/etapa. Cabeçalho com ícone + cor da
 * categoria, campos vindos do catálogo (com tooltip "?" e validação inline),
 * seção avançada em accordion, e prévia de mensagem + selo de janela 24h para
 * o "Enviar Mensagem".
 */
import React from 'react';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { HelpCircle, Clock, Sparkles, AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { VariableTextField } from '@/components/shared/VariableTextField';
import { FeatureHelp } from '@/components/shared/FeatureHelp';
import { MessagePreview } from './MessagePreview';
import { AddStepPopover } from './AddStepPopover';
import {
  CATEGORY_STYLES,
  avisoDoPasso,
  type CatalogEntry,
  type CatalogField,
} from './automationCatalog';
import { CLASSE_DA_TINTA } from '@/lib/cores/tintaLegivel';
import { validateConfig } from './stepValidation';

interface StepConfigPanelProps {
  entry: CatalogEntry;
  config: Record<string, any>;
  onChange: (key: string, value: any) => void;
  funnelStages: { id: string; name: string }[];
  quickReplies: { id: string; name: string; content?: string }[];
  customVariables: string[];
  attemptedSave?: boolean;
  /** Gatilho da automação: algumas condições só valem com um gatilho. */
  gatilho?: string | null;
  /** Para etapas sem tipo definido ainda: troca o subtipo. */
  onChangeType?: (subtype: string) => void;
  /**
   * Listas de escolha que não carregaram (lote E do checkup 2026-12): o campo
   * diz isso, com "Tentar de novo", em vez de abrir uma lista vazia.
   */
  listasQueFalharam?: Partial<Record<FonteDeOpcoes, LeituraQueFalhou>>;
}

export type FonteDeOpcoes = 'funnelStages' | 'quickReplies' | 'variaveis';
export interface LeituraQueFalhou {
  tentarDeNovo: () => void;
  tentando: boolean;
}

const TITULO_DA_LISTA_QUE_FALHOU: Record<FonteDeOpcoes, string> = {
  funnelStages: 'Não foi possível carregar as etapas do funil.',
  quickReplies: 'Não foi possível carregar as respostas rápidas.',
  variaveis: 'Não foi possível carregar as variáveis dos chatbots.',
};

const fonteDoCampo = (field: CatalogField): FonteDeOpcoes | null => {
  if (field.options) return null;
  if (field.type === 'variable') return 'variaveis';
  if (field.optionsSource === 'funnelStages' || field.optionsSource === 'quickReplies') return field.optionsSource;
  return null;
};

export const StepConfigPanel: React.FC<StepConfigPanelProps> = ({
  entry,
  config,
  onChange,
  funnelStages,
  quickReplies,
  customVariables,
  attemptedSave = false,
  gatilho,
  onChangeType,
  listasQueFalharam = {},
}) => {
  const s = CATEGORY_STYLES[entry.category];
  const validation = validateConfig(entry, config);
  const isMissing = (key: string) => attemptedSave && validation.missingKeys.includes(key);

  const resolveOptions = (field: CatalogField): { id: string; name: string }[] => {
    if (field.options) return field.options;
    if (field.optionsSource === 'funnelStages') return funnelStages;
    if (field.optionsSource === 'quickReplies')
      return quickReplies.map((r) => ({ id: r.id, name: r.name }));
    return [];
  };

  const renderField = (field: CatalogField) => {
    const value = config[field.key];
    const set = (v: any) => onChange(field.key, v);
    const invalid = isMissing(field.key);
    const errClass = invalid ? 'border-destructive focus-visible:ring-destructive' : '';

    switch (field.type) {
      case 'text':
        return <Input value={value || ''} onChange={(e) => set(e.target.value)} placeholder={field.placeholder || field.label} className={errClass} />;
      case 'number':
        return <Input type="number" value={value ?? ''} onChange={(e) => set(Number(e.target.value))} placeholder={field.label} className={errClass} />;
      case 'time':
        return <Input type="time" value={value || ''} onChange={(e) => set(e.target.value)} className={errClass} />;
      case 'textarea':
        return <Textarea rows={3} value={value || ''} onChange={(e) => set(e.target.value)} placeholder={field.label} className={errClass} />;
      case 'boolean':
        return (
          <div className="flex items-center gap-2 pt-1">
            <Switch checked={!!value} onCheckedChange={set} aria-label={field.label} />
            <span className="text-sm text-muted-foreground">{field.label}</span>
          </div>
        );
      case 'array':
        return (
          <Input
            value={Array.isArray(value) ? value.join(', ') : ''}
            onChange={(e) => set(e.target.value.split(',').map((x) => x.trim()).filter(Boolean))}
            placeholder={`${field.label} (separadas por vírgula)`}
            className={errClass}
          />
        );
      case 'text_with_vars':
        return <VariableTextField value={value || ''} onChange={set} customVariables={customVariables} placeholder={field.label} />;
      case 'textarea_with_vars':
        return <VariableTextField value={value || ''} onChange={set} customVariables={customVariables} multiline placeholder={field.label} />;
      case 'variable':
        return (
          <Select value={value || ''} onValueChange={set}>
            <SelectTrigger className={errClass}>
              <SelectValue placeholder="Selecione a variável" />
            </SelectTrigger>
            <SelectContent>
              {customVariables.length === 0 && !listasQueFalharam.variaveis && (
                <div className="px-2 py-1.5 text-xs text-muted-foreground">
                  Nenhuma variável de chatbot encontrada. Crie um chatbot que colete dados (nó "Fazer Pergunta").
                </div>
              )}
              {customVariables.map((name) => (
                <SelectItem key={name} value={name}>{'{' + name + '}'}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      case 'select':
      default: {
        const opts = resolveOptions(field);
        return (
          <Select value={value || ''} onValueChange={set}>
            <SelectTrigger className={errClass}>
              <SelectValue placeholder={`Selecione ${field.label.toLowerCase()}`} />
            </SelectTrigger>
            <SelectContent>
              {opts.map((o) => (
                <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        );
      }
    }
  };

  // IMPORTANTE: função que RETORNA JSX (chamada direta no .map), e não um
  // componente <FieldRow/>. Definir um componente dentro do render faz o React
  // remontar o input a cada tecla — o que tirava o foco/seleção ao digitar.
  const renderFieldRow = (field: CatalogField) => (
    <div key={field.key} className="space-y-1.5">
      {field.type !== 'boolean' && (
        <div className="flex items-center gap-1.5">
          <Label className="text-xs">
            {field.label}
            {field.required && <span className="ml-0.5 text-destructive">*</span>}
          </Label>
          {field.help && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" aria-label="Ajuda" className="text-muted-foreground hover:text-foreground">
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs text-xs">{field.help}</TooltipContent>
            </Tooltip>
          )}
        </div>
      )}
      {renderField(field)}
      {(() => {
        const fonte = fonteDoCampo(field);
        const falha = fonte ? listasQueFalharam[fonte] : undefined;
        if (!fonte || !falha) return null;
        return (
          <ErroAoCarregar
            cartao
            oQue="as opções"
            titulo={TITULO_DA_LISTA_QUE_FALHOU[fonte]}
            tentando={falha.tentando}
            onTentarDeNovo={falha.tentarDeNovo}
          />
        );
      })()}
      {isMissing(field.key) && <p className="text-xs text-destructive">Campo obrigatório.</p>}
    </div>
  );

  // Etapa sem tipo definido: oferece o picker.
  if (entry.key === 'unknown' && onChangeType) {
    return (
      <div className="space-y-3 p-4">
        <p className="text-sm text-muted-foreground">Escolha o que este passo deve fazer:</p>
        <AddStepPopover onSelect={onChangeType} align="start" gatilho={gatilho}>
          <button type="button" className="w-full rounded-lg border border-dashed p-3 text-sm hover:bg-muted">
            + Escolher o tipo do passo
          </button>
        </AddStepPopover>
      </div>
    );
  }

  const mainFields = entry.fields.filter((f) => !f.advanced);
  const advancedFields = entry.fields.filter((f) => f.advanced);
  const isSendMessage = entry.key === 'send_message';

  return (
    <div className="flex h-full flex-col">
      {/* Cabeçalho */}
      <div className="flex items-center gap-3 border-b p-4" style={{ backgroundColor: s.pintura.suave.backgroundColor }}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full shadow-sm" style={s.pintura.cheio}>
          <entry.Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className={cn('text-[10px] font-semibold uppercase tracking-wide', CLASSE_DA_TINTA)} style={s.pintura.texto}>{s.label}</p>
          <p className="truncate text-sm font-semibold">{entry.label}</p>
        </div>
        {entry.helpKey && <FeatureHelp helpKey={entry.helpKey} />}
      </div>

      {/* Corpo */}
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <p className="text-xs text-muted-foreground">{entry.description}</p>

        {avisoDoPasso(entry, gatilho) && (
          <div role="alert" className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-2.5">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
            <p className="text-[11px] text-warning">{avisoDoPasso(entry, gatilho)}</p>
          </div>
        )}

        {mainFields.map((field) => renderFieldRow(field))}

        {isSendMessage && (
          <>
            <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-2.5">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
              <p className="text-[11px] text-warning">
                Fora da janela de 24h, o WhatsApp só permite <strong>templates aprovados</strong>.
              </p>
            </div>
            <MessagePreview text={config.custom_message || ''} customVariables={customVariables} />
          </>
        )}

        {advancedFields.length > 0 && (
          <Accordion type="single" collapsible>
            <AccordionItem value="advanced" className="border-b-0">
              <AccordionTrigger className="py-2 text-xs font-medium text-muted-foreground hover:no-underline">
                <span className="flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" /> Opções avançadas</span>
              </AccordionTrigger>
              <AccordionContent className="space-y-4 pt-2">
                {advancedFields.map((field) => renderFieldRow(field))}
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        )}

        {/* Condições: deixa claro o comportamento "se falso, encerra" */}
        {entry.category === 'condition' && (
          <div className="rounded-md border bg-muted/40 p-2.5 text-[11px] text-muted-foreground">
            <p><span className="font-medium text-success">✓ Se verdadeiro:</span> a automação continua.</p>
            <p><span className="font-medium text-destructive">✕ Se falso:</span> a automação é encerrada aqui.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default StepConfigPanel;
