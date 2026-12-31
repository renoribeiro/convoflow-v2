// =============================================================================
// mensagem-ignorada.ts — toda mensagem que um webhook não grava deixa rastro
// =============================================================================
// Correção de 2026-12-31 (docs/RUNBOOK_mensagens_ignoradas.md). Em 30/12 uma
// mensagem que a Loja mandou do celular sumiu sem nenhum registro: o webhook
// do Evolution devolvia 200 e não gravava nada. Agora cada `return` que
// descarta uma mensagem nos três webhooks (Evolution, WAHA, Meta) passa por
// aqui e vira uma linha em public.mensagens_ignoradas.
//
// A linha é montada por LISTA FECHADA de campos: nunca texto, telefone, nome
// ou o corpo do webhook. O id da mensagem do WhatsApp fica (é o que permite
// achar a mensagem de novo no servidor); o BSUID da Meta fica só para a Meta.
// Gravar nunca derruba o webhook: erro vira aviso no registro.
// Sem I/O no que é regra: o Vitest testa sem Deno.
// =============================================================================

export type Provedor = 'evolution' | 'waha' | 'meta';
export type SituacaoDaIgnorada = 'ignorada' | 'pendente';
export type TipoDoEndereco = 'pessoa' | 'lid' | 'grupo' | 'status' | 'canal' | 'outro' | 'sem' | 'bsuid';

export interface MensagemIgnorada {
  tenantId: string | null | undefined;
  instanciaId: string | null | undefined;
  provedor: Provedor;
  /** O evento do provedor (messages.upsert, send.message, message, messages...). */
  evento: string;
  /** Por que não foi gravada (curto, minúsculas e _). */
  motivo: string;
  idDaMensagem?: string | null;
  enviada?: boolean | null;
  tipoDoEndereco?: TipoDoEndereco | null;
  tipoDaMensagem?: string | null;
  /** Hora da mensagem segundo o provedor (segundos Unix, ms ou ISO). */
  ocorridaEm?: unknown;
  /** pendente: o servidor tenta de novo (só Evolution, hoje). */
  situacao?: SituacaoDaIgnorada;
  /** Só Meta: identificador da pessoa no escopo da empresa. */
  bsuid?: string | null;
}

const SLUG = /^[a-z_]{2,40}$/;
const EVENTO = /^[a-z_.]{1,40}$/;
const TIPO = /^[A-Za-z_]{1,40}$/;
const TIPOS_DE_ENDERECO: ReadonlySet<string> = new Set(['pessoa', 'lid', 'grupo', 'status', 'canal', 'outro', 'sem', 'bsuid']);

/** A hora do provedor em ISO; null se não der para ler. Aceita segundos, ms ou ISO. */
export function horaDoProvedor(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v))) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return null;
    const ms = n < 1e12 ? n * 1000 : n;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof v === 'object' && v !== null && 'low' in (v as Record<string, unknown>)) {
    // Long do protobuf (Baileys): { low, high, unsigned }.
    return horaDoProvedor((v as { low: unknown }).low);
  }
  if (typeof v === 'string') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

/** O tipo de endereço de um JID (sem guardar o endereço). */
export function tipoDeEndereco(jid: unknown): TipoDoEndereco {
  if (typeof jid !== 'string' || !jid.trim()) return 'sem';
  const j = jid.trim().toLowerCase();
  if (j.endsWith('@g.us')) return 'grupo';
  if (j.endsWith('@broadcast')) return 'status';
  if (j.endsWith('@newsletter')) return 'canal';
  if (j.endsWith('@lid')) return 'lid';
  if (j.endsWith('@s.whatsapp.net') || j.endsWith('@c.us') || /^\+?\d{8,15}$/.test(j)) return 'pessoa';
  return 'outro';
}

/** A linha de public.mensagens_ignoradas. Só campos da lista; o resto é descartado. */
export function linhaDaIgnorada(p: MensagemIgnorada): Record<string, unknown> {
  const motivo = SLUG.test(p.motivo) ? p.motivo : 'motivo_invalido';
  const evento = EVENTO.test(p.evento) ? p.evento : 'desconhecido';
  const id = typeof p.idDaMensagem === 'string' && p.idDaMensagem.trim()
    ? p.idDaMensagem.trim().slice(0, 200)
    : null;
  const tipo = typeof p.tipoDaMensagem === 'string' && TIPO.test(p.tipoDaMensagem) ? p.tipoDaMensagem : null;
  const endereco = p.tipoDoEndereco && TIPOS_DE_ENDERECO.has(p.tipoDoEndereco) ? p.tipoDoEndereco : null;
  const bsuid = p.provedor === 'meta' && typeof p.bsuid === 'string' && p.bsuid.trim()
    ? p.bsuid.trim().slice(0, 200)
    : null;
  return {
    tenant_id: p.tenantId ?? null,
    whatsapp_instance_id: p.instanciaId ?? null,
    provedor: p.provedor,
    evento,
    motivo,
    id_da_mensagem: id,
    enviada: typeof p.enviada === 'boolean' ? p.enviada : null,
    tipo_do_endereco: endereco,
    tipo_da_mensagem: tipo,
    ocorrida_em: horaDoProvedor(p.ocorridaEm),
    situacao: p.situacao === 'pendente' && id ? 'pendente' : 'ignorada',
    bsuid,
  };
}

/** O pedaço do cliente do Supabase que a gravação usa. */
export interface BancoDaIgnorada {
  from(tabela: string): {
    upsert(linha: Record<string, unknown>, opcoes: { onConflict: string; ignoreDuplicates: boolean }): PromiseLike<{ error: { message?: string; code?: string } | null }>;
  };
}

interface Registro {
  warn(msg: string, ctx?: Record<string, unknown>): void;
  info?(msg: string, ctx?: Record<string, unknown>): void;
}

/**
 * Grava a linha. A mesma mensagem (provedor + id) entregue de novo não vira
 * outra linha. Nunca lança: o webhook segue.
 */
export async function registrarIgnorada(
  banco: BancoDaIgnorada,
  p: MensagemIgnorada,
  registro?: Registro,
): Promise<boolean> {
  const linha = linhaDaIgnorada(p);
  try {
    const { error } = await banco.from('mensagens_ignoradas').upsert(linha, {
      onConflict: 'provedor,id_da_mensagem',
      ignoreDuplicates: true,
    });
    if (error) {
      registro?.warn('Ignored message not recorded', { motivo: linha.motivo, provedor: linha.provedor, code: error.code ?? null });
      return false;
    }
    registro?.info?.('Message ignored', {
      motivo: linha.motivo,
      provedor: linha.provedor,
      situacao: linha.situacao,
      id: linha.id_da_mensagem,
    });
    return true;
  } catch (e) {
    registro?.warn('Ignored message not recorded', { motivo: linha.motivo, provedor: linha.provedor, erro: (e as { name?: string })?.name ?? 'erro' });
    return false;
  }
}

/**
 * Segura a função viva até a promessa terminar (EdgeRuntime.waitUntil do
 * Supabase), sem atrasar a resposta. Fora do Edge (Vitest), só deixa correr.
 */
export function emSegundoPlano(promessa: Promise<unknown>): void {
  const tarefa = promessa.catch(() => {});
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  try {
    runtime?.waitUntil?.(tarefa);
  } catch (_e) {
    // best-effort
  }
}
