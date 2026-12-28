/**
 * Pure, side-effect-free flow-execution helpers.
 *
 * This module is the canonical reference for the chatbot engine's decision
 * logic. The Deno Edge Function (supabase/functions/process-chatbot-message)
 * mirrors these exact semantics; keeping the logic here lets us unit-test it
 * with vitest without a Deno runtime or network.
 */
import type {
  ChatbotEdgeRow,
  ChatbotNodeRow,
  ConditionOperator,
  QuestionValidation,
  ShowOptionsOption,
} from '@/types/chatbot-flow.types';
import {
  DEFAULT_HANDLE,
  CONDITION_TRUE_HANDLE,
  CONDITION_FALSE_HANDLE,
} from '@/types/chatbot-flow.types';
import {
  INPUT_NODE_TYPES,
  TERMINAL_NODE_TYPES,
  SYSTEM_VARIABLES,
  CONDITION_ONLY_VARIABLES,
} from './flowConstants';
import { conferirTextos } from '@/lib/variaveis/porLugar';

export interface VariableContext {
  name?: string | null;
  first_name?: string | null;
  phone?: string | null;
  incoming_message?: string | null;
  /** Date/time pre-formatted by the caller (locale-aware). */
  date?: string;
  time?: string;
  datetime?: string;
  /** Session-collected custom variables. */
  [key: string]: string | null | undefined;
}

/**
 * Replace `{token}` occurrences with values from the context. Unknown tokens
 * are left as-is. Whitespace inside braces is tolerated: `{ name }`.
 */
export function substituteVariables(
  template: string | null | undefined,
  context: VariableContext
): string {
  if (!template) return '';
  return template.replace(/\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}/g, (match, token) => {
    const value = context[token as keyof VariableContext];
    return value === undefined || value === null ? match : String(value);
  });
}

/** Derive first_name from a full name. */
export function firstName(name?: string | null): string {
  if (!name) return '';
  return name.trim().split(/\s+/)[0] ?? '';
}

/** Evaluate a condition node. */
export function evaluateCondition(
  operator: ConditionOperator,
  variableValue: string | null | undefined,
  compareValue?: string | null
): boolean {
  const v = (variableValue ?? '').toString();
  const c = (compareValue ?? '').toString();
  switch (operator) {
    case 'empty':
      return v.trim() === '';
    case 'not_empty':
      return v.trim() !== '';
    case 'equals':
      return v.trim().toLowerCase() === c.trim().toLowerCase();
    case 'contains':
      return v.toLowerCase().includes(c.toLowerCase());
    default:
      return false;
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9\s().-]{8,20}$/;

/** Validate a user's free-text answer for an ask_question node. */
export function validateAnswer(
  validation: QuestionValidation,
  text: string
): boolean {
  const t = (text ?? '').trim();
  switch (validation) {
    case 'email':
      return EMAIL_RE.test(t);
    case 'phone':
      return PHONE_RE.test(t) && (t.replace(/\D/g, '').length >= 8);
    case 'number':
      return t !== '' && !Number.isNaN(Number(t.replace(',', '.')));
    case 'none':
    default:
      return t !== '';
  }
}

/** Does an incoming message match any of the trigger keywords? */
export function matchKeyword(message: string, keywords: string[]): boolean {
  if (!message || !keywords?.length) return false;
  const m = message.toLowerCase().trim();
  return keywords.some((k) => {
    const kw = k.toLowerCase().trim();
    return kw !== '' && m.includes(kw);
  });
}

/**
 * Match a user's reply to one of a menu's options. Accepts:
 *  - the 1-based index ("1", "2", ...)
 *  - an exact (case-insensitive) match of the option label or value
 * Returns the matched option or null.
 */
export function matchOption(
  text: string,
  options: ShowOptionsOption[]
): ShowOptionsOption | null {
  if (!text || !options?.length) return null;
  const t = text.trim().toLowerCase();

  const asIndex = Number(t);
  if (Number.isInteger(asIndex) && asIndex >= 1 && asIndex <= options.length) {
    return options[asIndex - 1] ?? null;
  }
  return (
    options.find(
      (o) =>
        o.label.trim().toLowerCase() === t ||
        o.value.trim().toLowerCase() === t
    ) ?? null
  );
}

/**
 * Resolve the next node id from `currentNodeId` following the edge whose
 * source_handle matches `handle`. Falls back to the DEFAULT_HANDLE edge, then
 * to any single outgoing edge.
 */
export function resolveNextNodeId(
  edges: Pick<ChatbotEdgeRow, 'source_node_id' | 'target_node_id' | 'source_handle'>[],
  currentNodeId: string,
  handle: string = DEFAULT_HANDLE
): string | null {
  const outgoing = edges.filter((e) => e.source_node_id === currentNodeId);
  if (outgoing.length === 0) return null;

  const byHandle = outgoing.find(
    (e) => (e.source_handle ?? DEFAULT_HANDLE) === handle
  );
  if (byHandle) return byHandle.target_node_id;

  const byDefault = outgoing.find(
    (e) => (e.source_handle ?? DEFAULT_HANDLE) === DEFAULT_HANDLE
  );
  if (byDefault) return byDefault.target_node_id;

  // Last resort: if there is exactly one outgoing edge, take it.
  return outgoing.length === 1 ? outgoing[0]!.target_node_id : null;
}

/** A node type pauses the flow waiting for user input. */
export function isInputNode(nodeType: string): boolean {
  return (INPUT_NODE_TYPES as string[]).includes(nodeType);
}

/** A node type terminates the flow (no outgoing edge required). */
export function isTerminalNode(nodeType: string): boolean {
  return (TERMINAL_NODE_TYPES as string[]).includes(nodeType);
}

// ---------------------------------------------------------------------------
// Publish validation
// ---------------------------------------------------------------------------
export interface FlowValidationResult {
  valid: boolean;
  errors: string[];
  /** node id -> human message, for highlighting problem nodes in red. */
  nodeErrors: Record<string, string>;
  /**
   * node id -> mensagem, para blocos que o motor alcança e que não funcionam
   * (condição que dá sempre Falso, Enviar Texto sem texto). Só blocos
   * alcançáveis a partir do Início entram: bloco solto nunca impede publicar.
   */
  blockErrors: Record<string, string>;
  /**
   * node id -> aviso, para blocos soltos: nada leva até eles a partir do Início,
   * então o motor nunca os roda. Aviso não impede salvar nem publicar.
   */
  avisos: Record<string, string>;
}

/** O aviso de um bloco que o Início não alcança. */
export const AVISO_BLOCO_SOLTO =
  'Bloco solto: nada leva até ele a partir do Início, então ele nunca roda. Ligue ao fluxo ou apague.';

/** Variáveis que algum bloco do bot grava (Fazer Pergunta e Salvar Variável). */
export function variaveisGravadasPelosBlocos(
  nodes: Pick<ChatbotNodeRow, 'node_type' | 'data'>[]
): Set<string> {
  const out = new Set<string>();
  for (const n of nodes) {
    const d = (n.data ?? {}) as { save_to_variable?: unknown; variable_name?: unknown };
    const nome =
      n.node_type === 'ask_question' ? d.save_to_variable
      : n.node_type === 'set_variable' ? d.variable_name
      : null;
    if (typeof nome === 'string' && nome.trim()) out.add(nome.trim());
  }
  return out;
}

/**
 * Os textos que o cliente recebe (mensagens, perguntas, menu e opções, valor de
 * Salvar Variável) com variável que o chatbot não troca. Devolve a frase pronta
 * ou nulo. As variáveis que os blocos gravam contam como aceitas.
 */
export function avisoDeVariaveisDoBot(
  nodes: Pick<ChatbotNodeRow, 'node_type' | 'data'>[]
): string | null {
  const textos: string[] = [];
  for (const n of nodes) {
    const d = (n.data ?? {}) as { message?: unknown; value?: unknown; options?: { label?: unknown }[] };
    if (['send_text', 'ask_question', 'show_options', 'transfer_agent', 'end_flow'].includes(n.node_type) && typeof d.message === 'string') {
      textos.push(d.message);
    }
    if (n.node_type === 'set_variable' && typeof d.value === 'string') textos.push(d.value);
    if (n.node_type === 'show_options' && Array.isArray(d.options)) {
      for (const o of d.options) if (typeof o?.label === 'string') textos.push(o.label);
    }
  }
  return conferirTextos(textos, 'chatbot', [...variaveisGravadasPelosBlocos(nodes)]).mensagem;
}

/** Variável que o motor calcula sozinho (a lista da tela e a do motor são a mesma). */
export function ehVariavelDeSistema(token: string): boolean {
  return (
    SYSTEM_VARIABLES.some((v) => v.token === token) ||
    CONDITION_ONLY_VARIABLES.some((v) => v.token === token)
  );
}

/** A condição lê algo que nem o sistema calcula nem um bloco grava: dá sempre Falso. */
export function condicaoSempreFalsa(variavel: string | null | undefined, gravadas: Set<string>): boolean {
  const v = (variavel ?? '').trim();
  if (!v) return false;
  return !ehVariavelDeSistema(v) && !gravadas.has(v);
}

/**
 * Ids alcançáveis a partir do Início seguindo as ligações. Sem informação de
 * destino nas ligações, não dá para saber: todos contam como alcançáveis.
 */
function idsAlcancaveis(
  nodes: Pick<ChatbotNodeRow, 'id' | 'node_type'>[],
  edges: { source_node_id: string; target_node_id?: string | null }[]
): Set<string> {
  if (edges.length > 0 && edges.every((e) => !e.target_node_id)) {
    return new Set(nodes.map((n) => n.id));
  }
  const seen = new Set<string>();
  const fila = nodes.filter((n) => n.node_type === 'start').map((n) => n.id);
  while (fila.length) {
    const id = fila.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const e of edges) {
      if (e.source_node_id === id && e.target_node_id && !seen.has(e.target_node_id)) {
        fila.push(e.target_node_id);
      }
    }
  }
  return seen;
}

/**
 * Resumo dos erros por nó. Fica em `errors` para quem só lê a lista, mas a tela
 * de publicação o substitui pela lista de blocos (que diz qual e leva até ele) —
 * por isso a constante é exportada, em vez de comparada por texto solto.
 */
export const FLOW_NODE_CONNECTION_ERROR = 'Há blocos com uma saída obrigatória sem ligação.';

/** Resumo dos erros de blocos que não funcionam (a tela lista cada bloco). */
export const FLOW_BLOCK_ERROR = 'Há blocos que não vão funcionar como estão.';

/**
 * Validate a flow graph before publishing:
 *  - exactly one start node
 *  - the start node has an outgoing edge
 *  - every non-terminal node has at least one outgoing edge
 *  - condition nodes have both true/false handles connected
 *  - show_options nodes have an edge per option
 */
export function validateFlowForPublish(
  nodes: Pick<ChatbotNodeRow, 'id' | 'node_type' | 'data'>[],
  edges: (Pick<ChatbotEdgeRow, 'source_node_id' | 'source_handle'> & { target_node_id?: string | null })[]
): FlowValidationResult {
  const errors: string[] = [];
  const nodeErrors: Record<string, string> = {};
  const blockErrors: Record<string, string> = {};

  const startNodes = nodes.filter((n) => n.node_type === 'start');
  if (startNodes.length === 0) {
    errors.push('O fluxo precisa de um bloco de Início.');
  } else if (startNodes.length > 1) {
    errors.push('O fluxo só pode ter um bloco de Início.');
  }

  // Só o que o Início alcança pode impedir publicar. Bloco solto vira aviso.
  const alcancaveis = idsAlcancaveis(nodes, edges);
  const avisos: Record<string, string> = {};

  const outgoingByNode = new Map<string, Set<string>>();
  for (const e of edges) {
    const set = outgoingByNode.get(e.source_node_id) ?? new Set<string>();
    set.add(e.source_handle ?? DEFAULT_HANDLE);
    outgoingByNode.set(e.source_node_id, set);
  }

  for (const node of nodes) {
    if (!alcancaveis.has(node.id)) {
      if (node.node_type !== 'start') avisos[node.id] = AVISO_BLOCO_SOLTO;
      continue;
    }
    if (isTerminalNode(node.node_type)) continue;
    const handles = outgoingByNode.get(node.id);

    if (!handles || handles.size === 0) {
      nodeErrors[node.id] = 'Este bloco não está ligado a nenhum outro.';
      continue;
    }

    if (node.node_type === 'condition') {
      const missing: string[] = [];
      if (!handles.has(CONDITION_TRUE_HANDLE)) missing.push('Verdadeiro');
      if (!handles.has(CONDITION_FALSE_HANDLE)) missing.push('Falso');
      if (missing.length) {
        nodeErrors[node.id] = `Conecte a(s) saída(s): ${missing.join(', ')}.`;
      }
    }

    if (node.node_type === 'show_options') {
      const options = (node.data?.options as ShowOptionsOption[]) ?? [];
      const missing = options.filter((o) => !handles.has(o.id));
      if (missing.length) {
        nodeErrors[node.id] = `Conecte todas as opções (${missing.length} sem saída).`;
      }
    }
  }

  if (Object.keys(nodeErrors).length) {
    errors.push(FLOW_NODE_CONNECTION_ERROR);
  }

  const gravadas = variaveisGravadasPelosBlocos(nodes);
  for (const node of nodes) {
    if (!alcancaveis.has(node.id)) continue;
    if (node.node_type === 'condition') {
      const variavel = String((node.data as { variable?: unknown })?.variable ?? '').trim();
      if (condicaoSempreFalsa(variavel, gravadas)) {
        blockErrors[node.id] =
          `Nenhum bloco deste bot grava a variável {${variavel}}. Esta condição vai dar sempre Falso. ` +
          'Grave a variável antes (Fazer Pergunta ou Salvar Variável) ou escolha outra.';
      }
    }
    if (node.node_type === 'send_text') {
      const texto = String((node.data as { message?: unknown })?.message ?? '').trim();
      if (!texto) blockErrors[node.id] = 'Escreva o texto da mensagem. Um Enviar Texto vazio não manda nada ao cliente.';
    }
  }
  if (Object.keys(blockErrors).length) errors.push(FLOW_BLOCK_ERROR);

  return { valid: errors.length === 0, errors, nodeErrors, blockErrors, avisos };
}
