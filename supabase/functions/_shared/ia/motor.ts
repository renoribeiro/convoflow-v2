// =============================================================================
// O motor do Agente de IA: uma mensagem do cliente entra, e daqui sai UMA
// destas coisas: nada, uma resposta, uma sugestão para a equipe, ou a conversa
// passada para uma pessoa.
// =============================================================================
// Puro: banco, relógio, IA e WhatsApp chegam por `deps`. Quem liga os fios de
// verdade é supabase/functions/agente-ia. O teste (src/lib/agentesIa/motor.test.ts)
// roda o mesmo código com a IA simulada.
//
// A ORDEM, e o motivo dela
//   1. decidirInicio: o agente pode entrar nesta conversa agora?
//   2. espera uns segundos: quem escreve em pedaços recebe uma resposta só;
//   3. reserva a mensagem no banco: a mesma nunca é respondida duas vezes;
//   4. o limite de gasto, e as passagens que não precisam de IA;
//   5. a IA responde, e a conferência fixa confere (chamar-ia.ts);
//   6. LÊ O BANCO DE NOVO antes de enviar: se alguém da equipe escreveu, pausou
//      ou chegou mensagem nova enquanto a IA pensava, não envia;
//   7. modo sugestão: vira sugestão. Senão confere a janela de 24 horas e envia.
// =============================================================================

import { fraseDoMotivo, mensagemDePassagem, type MotivoDaPassagem } from '../agentes-ia.ts';
import { chamarIA, codigoDaFalha, comApresentacao, resumirConversa, type MensagemDaConversa, type ProvedorDeIA, type RespostaDoProvedor } from './chamar-ia.ts';
import { dentroDoHorarioDoAgente, quandoAEquipeVolta, type HorarioDaLoja } from './horario.ts';
import { detectarPassagem, ehFigurinha, mensagensNovas, type MensagemDoBanco } from './passagem.ts';

/** O que public.agente_ia_contexto devolve. */
export interface ContextoDoAgente {
  agente: {
    id: string;
    nome: string;
    funcao: string;
    tom: string;
    ligado: boolean;
    horario: unknown;
    passagem: { palavras?: unknown; depoisDeMensagens?: unknown; mensagem?: unknown } | null;
    contatos: string;
    modo_sugestao: boolean;
    site: string | null;
  } | null;
  loja: { nome: string | null; business_hours: HorarioDaLoja | null } | null;
  plataforma: { ia_ligada: boolean; modelo_conversa: string; modelo_apoio: string };
  bloqueios: string[];
  conversation_id: string;
  provider: string | null;
  canal: string;
  contato_bloqueado: boolean;
  contato_novo: boolean;
  chatbot_ativo: boolean;
  chatbot_transferiu: boolean;
  humano_ultimo: string | null;
  /** A última mensagem que uma automação mandou nesta conversa (messages.source = 'automation'). */
  automacao_ultima?: string | null;
  estado: { estado: string; pausado: boolean; passou_em: string | null; retomado_em: string | null; ultima_tratada: string | null; agente_id: string | null } | null;
  respostas: number;
  /** Quantas mensagens o cliente mandou desde que o agente entrou. */
  mensagens_cliente: number;
  dentro_da_janela: boolean;
  /** O cliente já recebeu o aviso de que o agente parou (limite ou falha da IA). */
  parada_avisada?: boolean;
  ultima_recebida: string | null;
  mensagens: MensagemDoBanco[];
  /** O agente sabe demais para a IA ler tudo: o conhecimento vem vazio, e a busca acha os trechos. */
  busca?: boolean;
  conhecimento: string;
  /** O que a Loja aprovou em "Aprender com a equipe". null = não aprendeu nada. */
  jeito?: unknown;
}

export interface DependenciasDoMotor {
  provedor: ProvedorDeIA | null;
  contexto(): Promise<ContextoDoAgente | null>;
  esperar(ms: number): Promise<void>;
  agora(): Date;
  /** Conta com acesso e cota de mensagens do teste grátis. Na dúvida, false. */
  podeEnviar(): Promise<boolean>;
  reservar(conversa: string, agente: string, mensagem: string): Promise<boolean>;
  sugerir(conversa: string, agente: string, mensagem: string, tipo: 'resposta' | 'passagem', texto: string): Promise<void>;
  passar(conversa: string, agente: string, motivo: MotivoDaPassagem, frase: string, resumo: string): Promise<void>;
  /** Lança se não gravar. */
  registrarGasto(tipo: 'conversa' | 'resumo', conversa: string, agente: string, modelo: string, r: RespostaDoProvedor): Promise<void>;
  enviar(texto: string): Promise<boolean>;
  /** Marca que o cliente vai receber o aviso de parada. true = esta chamada ganhou; uma por conversa. */
  marcarAvisoDeParada(conversa: string): Promise<boolean>;
  /** Avisa os Superadmins que a IA parou por chave, crédito ou permissão. Nunca lança. */
  avisarFalhaDaIA(codigo: 401 | 402 | 403): Promise<void>;
  /** Os trechos do que o agente sabe parecidos com a conversa (busca.ts). Lança se não der. */
  buscarNoQueSabe(conversa: MensagemDaConversa[], conversaId: string, agente: string): Promise<string>;
}

/** Depois que uma pessoa escreve, o agente fica fora por este tempo. */
export const HORAS_COM_PESSOA = 12;
/**
 * Depois que uma automação manda mensagem na conversa, o agente fica fora por
 * este tempo, para os dois não responderem juntos. A mensagem do cliente que
 * chegar nesse meio tempo fica em Conversas para a equipe; se o cliente
 * escrever de novo depois dos 10 minutos, o agente lê as duas e responde.
 */
export const MINUTOS_DEPOIS_DA_AUTOMACAO = 10;
/** A espera para juntar as mensagens picadas do cliente. */
export const ESPERA_MS = 8_000;

export type MotivoDeNada =
  | 'sem_agente' | 'ia_nao_configurada' | 'bloqueado' | 'canal' | 'contato_bloqueado' | 'pausado' | 'chatbot' | 'automacao' | 'pessoa_atendendo'
  | 'fora_do_horario' | 'contato_antigo' | 'sem_mensagem' | 'sem_acesso' | 'mais_nova' | 'ja_tratada' | 'mudou';

export type ResultadoDoMotor =
  | { fez: 'nada'; motivo: MotivoDeNada }
  | { fez: 'respondeu' }
  | { fez: 'sugeriu' }
  | { fez: 'passou'; motivo: MotivoDaPassagem; avisouCliente: boolean };

const ms = (quando: string | null | undefined): number => (quando ? Date.parse(quando) || 0 : 0);

/** O agente entra nesta conversa agora? null = entra. */
export function decidirInicio(c: ContextoDoAgente | null, agora: Date): MotivoDeNada | null {
  if (!c?.agente?.ligado || !c.conversation_id) return 'sem_agente';
  if (!c.plataforma?.ia_ligada) return 'ia_nao_configurada';
  if (c.provider === 'instagram' || c.canal === 'instagram') return 'canal';
  if (c.bloqueios.some((b) => b !== 'teto_atingido')) return 'bloqueado';
  if (c.contato_bloqueado) return 'contato_bloqueado';
  if (c.estado?.pausado) return 'pausado';
  if (c.chatbot_ativo || c.chatbot_transferiu) return 'chatbot';
  const automacao = ms(c.automacao_ultima);
  if (automacao > 0 && agora.getTime() - automacao < MINUTOS_DEPOIS_DA_AUTOMACAO * 60_000) return 'automacao';

  const pessoa = ms(c.humano_ultimo);
  const recente = agora.getTime() - pessoa < HORAS_COM_PESSOA * 3_600_000;
  if (c.estado?.estado === 'com_pessoa') {
    // Passada para a equipe: só volta depois que uma pessoa respondeu e a
    // conversa ficou parada, ou com "Retomar agente".
    if (pessoa === 0 || pessoa < ms(c.estado.passou_em) - 60_000 || recente) return 'pessoa_atendendo';
  } else if (pessoa > ms(c.estado?.retomado_em) && recente) {
    return 'pessoa_atendendo';
  }

  if (!dentroDoHorarioDoAgente(c.agente.horario, c.loja?.business_hours, agora)) return 'fora_do_horario';
  const jaEstaNaConversa = c.estado?.agente_id === c.agente.id;
  if (c.agente.contatos === 'novos' && !c.contato_novo && !jaEstaNaConversa) return 'contato_antigo';
  return null;
}

const paraAIA = (mensagens: MensagemDoBanco[]): MensagemDaConversa[] =>
  mensagens.filter((m) => m.texto.trim()).map((m) => ({ de: m.de, texto: m.texto }));

/**
 * A mensagem ao passar, com o dia e a hora em que a equipe volta quando a Loja
 * está fechada. Na primeira mensagem do agente nesta conversa ele se apresenta
 * antes, mesmo passando direto para a equipe (Termos 8.4(d)).
 */
export function mensagemAoPassar(c: ContextoDoAgente, agora: Date): string {
  const texto = mensagemDePassagem(c.agente?.passagem?.mensagem, quandoAEquipeVolta(c.loja?.business_hours, agora));
  return c.respostas === 0 && c.agente ? comApresentacao(texto, c.agente.nome, c.loja?.nome ?? '') : texto;
}

export async function atenderMensagem(deps: DependenciasDoMotor): Promise<ResultadoDoMotor> {
  const nada = (motivo: MotivoDeNada): ResultadoDoMotor => ({ fez: 'nada', motivo });
  if (!deps.provedor) return nada('ia_nao_configurada');

  const antes = await deps.contexto();
  const impedido = decidirInicio(antes, deps.agora());
  if (impedido) return nada(impedido);
  if (!(await deps.podeEnviar())) return nada('sem_acesso');

  await deps.esperar(ESPERA_MS);
  const c = await deps.contexto();
  const mudou = decidirInicio(c, deps.agora());
  if (!c?.agente || mudou) return nada(mudou ?? 'sem_agente');
  if (c.ultima_recebida !== antes?.ultima_recebida) return nada('mais_nova');
  const novas = mensagensNovas(c.mensagens);
  if (!c.ultima_recebida || novas.length === 0 || novas.every(ehFigurinha)) return nada('sem_mensagem');

  const agente = c.agente;
  const mensagem = c.ultima_recebida;
  if (!(await deps.reservar(c.conversation_id, agente.id, mensagem))) return nada('ja_tratada');

  /** Ninguém da equipe entrou, nada foi pausado e não chegou mensagem nova. */
  const aindaVale = async (): Promise<ContextoDoAgente | null> => {
    const d = await deps.contexto();
    return d && !decidirInicio(d, deps.agora()) && d.ultima_recebida === mensagem ? d : null;
  };

  const passar = async (motivo: MotivoDaPassagem, silencioso: boolean): Promise<ResultadoDoMotor> => {
    const semGastar = motivo === 'teto_atingido' || motivo === 'falha_da_ia';
    // O agente parou (limite do mês ou IA com problema): o cliente recebe a
    // mensagem de passagem em vez de silêncio, uma vez por conversa (2026-12-27).
    const parou = semGastar;
    const resumo = await resumirConversa(paraAIA(c.mensagens), c.plataforma.modelo_apoio, {
      provedor: semGastar ? null : deps.provedor,
      registrarGasto: (modelo, r) => deps.registrarGasto('resumo', c.conversation_id, agente.id, modelo, r),
    });
    const atual = await aindaVale();
    // Uma pessoa já assumiu ou pausou: não há o que passar. Mensagem nova no
    // meio do caminho ainda precisa de alguém, então a passagem vale.
    if (!atual) {
      const d = await deps.contexto();
      if (!d || decidirInicio(d, deps.agora())) return nada('mudou');
    }
    await deps.passar(c.conversation_id, agente.id, motivo, fraseDoMotivo(motivo), resumo);
    if ((silencioso && !parou) || !c.dentro_da_janela) return { fez: 'passou', motivo, avisouCliente: false };
    if (parou && (c.parada_avisada || !(await deps.marcarAvisoDeParada(c.conversation_id)))) {
      return { fez: 'passou', motivo, avisouCliente: false };
    }
    const texto = mensagemAoPassar(c, deps.agora());
    if (agente.modo_sugestao) {
      await deps.sugerir(c.conversation_id, agente.id, mensagem, 'passagem', texto);
      return { fez: 'passou', motivo, avisouCliente: false };
    }
    const saiu = (await deps.podeEnviar()) && (await deps.enviar(texto));
    return { fez: 'passou', motivo, avisouCliente: saiu };
  };

  if (c.bloqueios.includes('teto_atingido')) return passar('teto_atingido', true);
  const automatico = detectarPassagem(novas, agente.passagem, c.respostas, c.mensagens_cliente);
  if (automatico) return passar(automatico, false);

  let conhecimento = c.conhecimento;
  if (c.busca) {
    try {
      conhecimento = await deps.buscarNoQueSabe(paraAIA(c.mensagens), c.conversation_id, agente.id);
    } catch (e) {
      const codigo = codigoDaFalha(e instanceof Error ? e.message : String(e));
      if (codigo) await deps.avisarFalhaDaIA(codigo);
      return passar('falha_da_ia', true);
    }
  }

  const r = await chamarIA(
    {
      agente,
      nomeDaLoja: c.loja?.nome ?? '',
      conhecimento,
      jeito: c.jeito,
      conversa: paraAIA(c.mensagens),
      modelo: c.plataforma.modelo_conversa,
      bloqueios: c.bloqueios,
      primeiraResposta: c.respostas === 0,
    },
    { provedor: deps.provedor, registrarGasto: (modelo, x) => deps.registrarGasto('conversa', c.conversation_id, agente.id, modelo, x) },
  );
  if (!r.ok) {
    if (r.motivo === 'ia_nao_configurada' || r.motivo === 'bloqueado') return nada('bloqueado');
    const codigo = r.motivo === 'falha_da_ia' ? codigoDaFalha(r.detalhe) : null;
    if (codigo) await deps.avisarFalhaDaIA(codigo);
    return passar(r.motivo, r.silencioso);
  }

  const agora = await aindaVale();
  if (!agora?.agente) return nada('mudou');

  if (agora.agente.modo_sugestao) {
    await deps.sugerir(c.conversation_id, agente.id, mensagem, 'resposta', r.texto);
    return { fez: 'sugeriu' };
  }
  if (!agora.dentro_da_janela) return passar('fora_da_janela', true);
  if (!(await deps.podeEnviar())) return nada('sem_acesso');
  if (!(await deps.enviar(r.texto))) return passar('nao_enviou', true);
  return { fez: 'respondeu' };
}
