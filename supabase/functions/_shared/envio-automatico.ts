// Decisões PURAS do envio automático (automações, sequências e follow ups
// agendados). Compartilhado entre job-worker, automation-processor,
// process-followup-dispatch (Deno) e os testes Vitest (Node): nada específico
// de Deno aqui. Teste: src/lib/automation/envioAutomatico.test.ts.

import { extractMessageId } from './followup-logic.ts';

// ── Origem da mensagem (C13) ─────────────────────────────────────────────────

/** Quem mandou, quando o job não diz. O automation-processor sempre diz. */
export const ORIGEM_AUTOMACAO = 'automation';

/** O `source` que vai na linha de messages. Job sem origem vale automação. */
export function origemDoEnvio(jobData: Record<string, unknown>): string {
  const s = jobData?.source;
  return typeof s === 'string' && s.trim() !== '' ? s : ORIGEM_AUTOMACAO;
}

/**
 * A linha da mensagem automática, gravada ANTES do envio (como o chatbot):
 * o eco do Evolution a reconhece pelo texto ainda sem id. `is_from_bot` e
 * `source` fazem todo leitor tratá-la como automática, nunca como resposta de
 * pessoa. Sem `evolution_message_id` de propósito: o id só entra depois.
 */
export function linhaDaMensagemAutomatica(o: {
  contactId: string;
  tenantId: string;
  instanceId: string;
  content: string;
  source: string;
}): Record<string, unknown> {
  return {
    contact_id: o.contactId,
    tenant_id: o.tenantId,
    whatsapp_instance_id: o.instanceId,
    direction: 'outbound',
    message_type: 'text',
    content: o.content,
    status: 'pending',
    is_from_bot: true,
    source: o.source,
  };
}

/** O id que o provedor devolveu, ou null. Nunca um texto como 'unknown'. */
export function idDoProvedor(result: unknown): string | null {
  return extractMessageId(result);
}

/** O que gravar na linha depois da resposta do provedor. */
export function resultadoDoEnvio(o: {
  saiu: boolean;
  id?: string | null;
  erro?: string;
}): { status: 'sent' | 'failed'; evolution_message_id?: string; error_message?: string } {
  if (o.saiu) {
    return o.id ? { status: 'sent', evolution_message_id: o.id } : { status: 'sent' };
  }
  return { status: 'failed', error_message: (o.erro ?? 'O envio não foi aceito.').slice(0, 200) };
}

// ── "Não quero receber" (A2) ─────────────────────────────────────────────────

export const MOTIVO_NAO_RECEBER = 'O contato pediu para não receber mensagens automáticas.';

/** contacts.opt_out_mass_message. Só `true` vale: ausente não bloqueia. */
export function contatoPediuParaNaoReceber(
  contato: { opt_out_mass_message?: boolean | null } | null | undefined,
): boolean {
  return contato?.opt_out_mass_message === true;
}

// ── Freio de repetição de etapa (A3) ─────────────────────────────────────────

export const LIMITE_REPETICAO_DE_ETAPA = { maximo: 3, janelaMinutos: 10 } as const;

export const MOTIVO_REPETICAO_DE_ETAPA =
  `Parada para não repetir sem fim: esta automação já rodou ${LIMITE_REPETICAO_DE_ETAPA.maximo} vezes para este contato em ${LIMITE_REPETICAO_DE_ETAPA.janelaMinutos} minutos.`;

/** `jaRodou` = execuções do mesmo fluxo e contato dentro da janela. */
export function repeticaoDeEtapaExcedida(jaRodou: number): boolean {
  return jaRodou >= LIMITE_REPETICAO_DE_ETAPA.maximo;
}

/** Início da janela de contagem, em ISO. */
export function desdeDaRepeticao(agora: Date): string {
  return new Date(agora.getTime() - LIMITE_REPETICAO_DE_ETAPA.janelaMinutos * 60_000).toISOString();
}

// ── Janela de 24h que não conferiu (A5) ──────────────────────────────────────

/**
 * Resposta do RPC is_within_service_window. Erro (ou resposta que não é
 * true/false) NUNCA vale como "dentro": a decisão é não enviar agora.
 */
export function decidirJanela(o: {
  erro: boolean;
  dentro: boolean | null | undefined;
}): 'dentro' | 'fora' | 'nao_conferiu' {
  if (o.erro) return 'nao_conferiu';
  if (o.dentro === true) return 'dentro';
  if (o.dentro === false) return 'fora';
  return 'nao_conferiu';
}

export const ESPERA_DA_JANELA_MINUTOS = 5;
export const MAXIMO_PADRAO_DE_TENTATIVAS = 3;

export type NovaTentativa =
  | { acao: 'recolocar'; em: Date; motivo: string }
  | { acao: 'falhar'; motivo: string };

/** `tentativasFeitas` já conta a tentativa que acabou de falhar. */
export function decidirNovaTentativa(o: {
  tentativasFeitas: number;
  maximo: number | null | undefined;
  agora: Date;
}): NovaTentativa {
  const maximo = o.maximo && o.maximo > 0 ? o.maximo : MAXIMO_PADRAO_DE_TENTATIVAS;
  if (o.tentativasFeitas >= maximo) {
    return {
      acao: 'falhar',
      motivo: 'Não foi possível conferir a janela de 24 horas do WhatsApp depois de várias tentativas. A mensagem não foi enviada.',
    };
  }
  const em = new Date(o.agora.getTime() + ESPERA_DA_JANELA_MINUTOS * 60_000);
  return {
    acao: 'recolocar',
    em,
    motivo: `Não foi possível conferir a janela de 24 horas do WhatsApp. Nova tentativa em ${ESPERA_DA_JANELA_MINUTOS} minutos.`,
  };
}

// ── Sequências (A4) ──────────────────────────────────────────────────────────

export const NOME_DO_INDICE_DA_SEQUENCIA = 'uq_fsenr_sequencia_contato_ativo';
export const MENSAGEM_JA_NA_SEQUENCIA = 'Este contato já está nesta sequência.';

/**
 * Frase para a pessoa quando a inscrição é recusada por já existir uma ativa
 * (gatilho com CF422, ou o índice único numa corrida). Outro erro: null.
 */
export function inscricaoRepetida(erro: unknown): string | null {
  const e = (erro ?? null) as { code?: unknown; message?: unknown } | null;
  if (!e) return null;
  const code = typeof e.code === 'string' ? e.code : '';
  const message = typeof e.message === 'string' ? e.message : '';
  if (code === 'CF422' && message === MENSAGEM_JA_NA_SEQUENCIA) return MENSAGEM_JA_NA_SEQUENCIA;
  if (code === '23505' && message.includes(NOME_DO_INDICE_DA_SEQUENCIA)) return MENSAGEM_JA_NA_SEQUENCIA;
  return null;
}

/**
 * Reserva do passo: quem reivindica adia o próximo horário por este tempo.
 * Se cair no meio do envio, o passo volta sozinho depois dele.
 */
export const JANELA_DA_RESERVA_MINUTOS = 10;

export function fimDaReserva(agora: Date): string {
  return new Date(agora.getTime() + JANELA_DA_RESERVA_MINUTOS * 60_000).toISOString();
}
