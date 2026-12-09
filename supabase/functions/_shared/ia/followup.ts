// =============================================================================
// O follow up do Agente de IA: pode sair agora?
// =============================================================================
// Quem inscreve é public.agente_ia_inscrever, depois que o agente respondeu
// sozinho. Quem manda é o process-followup-dispatch, o mesmo de toda sequência:
// ele continua dono da janela de 24 horas do número oficial (fora dela só sai
// modelo aprovado). Aqui ficam as regras que só valem para a inscrição feita
// pelo agente, conferidas ANTES de cada passo:
//   - o agente segue ligado, sem bloqueio, com o follow up na mesma sequência;
//   - ninguém da equipe está atendendo, e o contato não pediu para parar;
//   - o cliente não respondeu depois da inscrição;
//   - entre 8 e 20 horas na Loja;
//   - a mensagem passa na mesma conferência das respostas.
// Na dúvida, para ou espera. Arquivo puro.
// =============================================================================

import { conferirResposta } from '../agentes-ia.ts';
import { agoraNaLoja, FUSO_PADRAO } from './relogio.ts';

/** O que public.agente_ia_followup_contexto devolve. */
export interface ContextoDoFollowup {
  /** null = o agente foi apagado ou não atende mais este número. */
  agente: {
    id: string;
    ligado: boolean;
    modo_sugestao: boolean;
    site: string | null;
    followup_ligado: boolean;
    followup_sequencia_id: string | null;
  } | null;
  ia_ligada: boolean | null;
  bloqueios: string[] | null;
  canal: string | null;
  contato_bloqueado: boolean | null;
  chatbot: boolean | null;
  estado: string | null;
  pausado: boolean | null;
  humano_ultimo: string | null;
  cliente_ultimo: string | null;
  fuso: string | null;
  conhecimento: string | null;
}

export interface InscricaoDoAgente {
  sequence_id: string;
  enrolled_at: string;
}

export type DecisaoDoFollowup = { faz: 'enviar' } | { faz: 'adiar'; ate: Date } | { faz: 'parar'; motivo: string };

/** Uma pessoa escreveu há menos que isto: o agente não entra. Igual ao motor. */
export const HORAS_COM_PESSOA = 12;
export const HORA_DE_COMECAR = 8;
export const HORA_DE_PARAR = 20;

/** Motivos que a pessoa lê na lista de follow ups. */
export const MOTIVOS = {
  desligado: 'O agente foi desligado ou não faz mais este follow up',
  bloqueado: 'O agente não pode responder agora',
  contato: 'O contato pediu para não receber mensagens',
  pessoa: 'Uma pessoa da equipe está atendendo',
  respondeu: 'O cliente respondeu',
  chatbot: 'A conversa está com o chatbot',
} as const;

const ms = (quando: string | null | undefined): number => (quando ? Date.parse(quando) || 0 : 0);

/** A próxima hora boa, ou null se agora já é. */
export function proximaHoraBoa(agora: Date, fuso: string | null | undefined): Date | null {
  let minuto: number;
  try {
    minuto = agoraNaLoja(agora, fuso || FUSO_PADRAO).minuto;
  } catch {
    // Fuso estragado no cadastro da Loja.
    minuto = agoraNaLoja(agora).minuto;
  }
  const comeca = HORA_DE_COMECAR * 60;
  if (minuto >= comeca && minuto < HORA_DE_PARAR * 60) return null;
  const faltam = minuto < comeca ? comeca - minuto : 24 * 60 - minuto + comeca;
  return new Date(agora.getTime() + faltam * 60_000);
}

export function decidirFollowup(c: ContextoDoFollowup | null, inscricao: InscricaoDoAgente, agora: Date): DecisaoDoFollowup {
  const parar = (motivo: string): DecisaoDoFollowup => ({ faz: 'parar', motivo });
  const a = c?.agente;
  if (!c || !a || !a.ligado || !a.followup_ligado || a.followup_sequencia_id !== inscricao.sequence_id) return parar(MOTIVOS.desligado);
  // No modo sugestão nada sai sem uma pessoa apertar o botão.
  if (a.modo_sugestao || c.canal === 'instagram') return parar(MOTIVOS.desligado);
  if (c.ia_ligada !== true || (c.bloqueios ?? []).length > 0) return parar(MOTIVOS.bloqueado);
  if (c.contato_bloqueado !== false) return parar(MOTIVOS.contato);
  const inscrito = ms(inscricao.enrolled_at);
  const pessoa = ms(c.humano_ultimo);
  if (c.pausado || c.estado === 'com_pessoa' || pessoa > inscrito || agora.getTime() - pessoa < HORAS_COM_PESSOA * 3_600_000) {
    return parar(MOTIVOS.pessoa);
  }
  if (ms(c.cliente_ultimo) > inscrito) return parar(MOTIVOS.respondeu);
  if (c.chatbot) return parar(MOTIVOS.chatbot);
  const ate = proximaHoraBoa(agora, c.fuso);
  return ate ? { faz: 'adiar', ate } : { faz: 'enviar' };
}

/** A mesma conferência das respostas. null = pode sair; senão, a frase para a Loja. */
export function conferirFollowup(texto: string, c: ContextoDoFollowup): string | null {
  const r = conferirResposta(texto, { conhecimento: c.conhecimento, site: c.agente?.site });
  return r.ok ? null : r.motivo.replace(/^A resposta/, 'A mensagem');
}
