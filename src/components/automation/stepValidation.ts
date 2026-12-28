/**
 * Validação derivada (UI-only) de completude de uma etapa/gatilho, a partir do
 * catálogo. Não altera dados — só calcula "Configurado ✓" vs "Incompleto ⚠"
 * e quais campos obrigatórios faltam (para borda vermelha + selo no card).
 */
import { getCatalogEntry, type CatalogEntry } from './automationCatalog';

function isEmptyValue(v: unknown): boolean {
  if (v === null || v === undefined) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

export interface StepValidation {
  complete: boolean;
  /** rótulos dos campos obrigatórios vazios */
  missing: string[];
  /** chaves dos campos obrigatórios vazios (para destacar inputs) */
  missingKeys: string[];
}

export function validateConfig(entry: CatalogEntry | undefined, config: Record<string, unknown>): StepValidation {
  if (!entry) return { complete: false, missing: [], missingKeys: [] };

  const cfg = config ?? {};
  const missing: string[] = [];
  const missingKeys: string[] = [];

  for (const f of entry.fields) {
    if (f.required && isEmptyValue(cfg[f.key])) {
      missing.push(f.label);
      missingKeys.push(f.key);
    }
  }

  // Regra especial: "Enviar Mensagem" precisa de uma resposta rápida OU de um
  // texto. Vazio, aparecia "Configurado" e o motor falhava o passo depois
  // ("nenhum conteúdo"), em automação ativa inclusive (achado 86).
  if (entry.key === 'send_message' && isEmptyValue(cfg.quick_reply_id) && isEmptyValue(cfg.custom_message)) {
    missing.push('Resposta rápida ou mensagem personalizada');
    missingKeys.push('quick_reply_id', 'custom_message');
  }

  // Regra especial: "Atualizar Contato" com campo personalizado exige a chave.
  if (entry.key === 'update_contact' && cfg.field === 'custom' && isEmptyValue(cfg.custom_key)) {
    missing.push('Nome do campo personalizado');
    missingKeys.push('custom_key');
  }

  return { complete: missing.length === 0, missing, missingKeys };
}

/** Conveniência: valida uma etapa do fluxo (usa config.type como subtipo). */
export function validateStep(step: { config?: Record<string, unknown> }): StepValidation {
  const cfg = step?.config ?? {};
  const entry = getCatalogEntry(cfg.type as string);
  if (!entry) {
    // etapa criada mas tipo ainda não escolhido
    return { complete: false, missing: ['Tipo do passo'], missingKeys: ['type'] };
  }
  return validateConfig(entry, cfg);
}

/**
 * O que ainda falta para uma automação poder ficar ativa (a mesma conta que o
 * construtor faz ao salvar). Lista vazia = pode ativar. Aceita `steps` como vêm
 * do banco (lista ou texto JSON).
 */
export function faltaParaAtivar(flow: {
  trigger_type?: string | null;
  trigger_config?: Record<string, unknown> | null;
  steps: unknown;
}): string[] {
  let steps: { config?: Record<string, unknown> }[] = [];
  try {
    const parsed = typeof flow.steps === 'string' ? JSON.parse(flow.steps) : flow.steps;
    if (Array.isArray(parsed)) steps = parsed;
  } catch {
    steps = [];
  }
  if (steps.length === 0) return ['adicione pelo menos um passo'];

  const falta: string[] = [];
  const gatilho = getCatalogEntry(flow.trigger_type);
  if (gatilho) {
    const v = validateConfig(gatilho, flow.trigger_config ?? {});
    if (!v.complete) falta.push(`Gatilho (${gatilho.label}): ${v.missing.join(', ')}`);
  }
  steps.forEach((s, i) => {
    const v = validateStep(s);
    if (v.complete) return;
    const nome = getCatalogEntry(s.config?.type as string)?.label ?? 'tipo não escolhido';
    falta.push(`Passo ${i + 1} (${nome}): ${v.missing.join(', ')}`);
  });
  return falta;
}
