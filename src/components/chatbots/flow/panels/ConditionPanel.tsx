import React, { useState, useEffect } from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { validateNodeData } from '@/lib/validations/chatbot-flow';
import { CONDITION_ONLY_VARIABLES, SYSTEM_VARIABLES } from '@/lib/chatbot/flowConstants';
import { condicaoSempreFalsa } from '@/lib/chatbot/flowEngine';
import { AlertTriangle } from 'lucide-react';
import type { ConditionNodeData, ChatbotVariableRow } from '@/types/chatbot-flow.types';

interface Props {
  data: ConditionNodeData;
  variables: ChatbotVariableRow[];
  onChange: (patch: Partial<ConditionNodeData>) => void;
}

const OPERATORS = [
  { value: 'contains', label: 'contém' },
  { value: 'equals', label: 'igual a' },
  { value: 'not_empty', label: 'não está vazio' },
  { value: 'empty', label: 'está vazio' },
];

const ConditionPanel: React.FC<Props> = ({ data, variables, onChange }) => {
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (d: ConditionNodeData) => {
    const r = validateNodeData('condition', d);
    if (!r.success) {
      const errs: Record<string, string> = {};
      r.error.errors.forEach((e) => { errs[e.path.join('.')] = e.message; });
      setErrors(errs);
    } else {
      setErrors({});
    }
  };

  useEffect(() => { validate(data); }, []);

  const emit = (patch: Partial<ConditionNodeData>) => {
    const next = { ...data, ...patch };
    onChange(patch);
    validate(next);
  };

  // `variables` aqui são só as que algum bloco do bot grava (a tela monta a lista pelos blocos).
  const gravadas = new Set(variables.map((v) => v.name));
  const allVarOptions = [
    ...SYSTEM_VARIABLES.map((v) => ({ value: v.token, label: `{${v.token}} (${v.label})` })),
    ...CONDITION_ONLY_VARIABLES.map((v) => ({ value: v.token, label: `{${v.token}} (${v.label})` })),
    ...variables.map((v) => ({ value: v.name, label: `{${v.name}}` })),
  ];
  const semGravador = condicaoSempreFalsa(data.variable, gravadas);
  if (semGravador && data.variable && !allVarOptions.some((o) => o.value === data.variable)) {
    allVarOptions.push({ value: data.variable, label: `{${data.variable}} (nenhum bloco grava)` });
  }

  const hideValue = data.operator === 'empty' || data.operator === 'not_empty';

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label>Variável *</Label>
        <Select value={data.variable} onValueChange={(v) => emit({ variable: v })}>
          <SelectTrigger className={errors.variable ? 'border-destructive' : ''}>
            <SelectValue placeholder="Selecione uma variável" />
          </SelectTrigger>
          <SelectContent>
            {allVarOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {errors.variable && <p className="text-xs text-destructive">{errors.variable}</p>}
        {semGravador && (
          <p role="alert" className="flex items-start gap-1.5 text-xs text-warning">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
            Nenhum bloco deste bot grava esta variável. Esta condição vai dar sempre Falso.
          </p>
        )}
      </div>

      <div className="space-y-1">
        <Label>Comparação</Label>
        <Select value={data.operator} onValueChange={(v) => emit({ operator: v as any })}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OPERATORS.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!hideValue && (
        <div className="space-y-1">
          <Label>Valor para comparar *</Label>
          <Input
            value={data.value ?? ''}
            onChange={(e) => emit({ value: e.target.value })}
            placeholder="Valor"
            className={errors.value ? 'border-destructive' : ''}
          />
          {errors.value && <p className="text-xs text-destructive">{errors.value}</p>}
        </div>
      )}

      <div className="pt-1 text-xs text-muted-foreground space-y-0.5">
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-success inline-block" />
          Saída <strong>Verdadeiro</strong>: conecte ao próximo bloco quando a condição for satisfeita
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-destructive inline-block" />
          Saída <strong>Falso</strong>: conecte ao próximo bloco quando não for satisfeita
        </div>
      </div>
    </div>
  );
};

export default ConditionPanel;
