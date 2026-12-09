// Quando o Agente de IA passa a conversa para uma pessoa SEM perguntar à IA:
// o cliente pediu gente, reclamou, falou de pagamento, mandou áudio ou arquivo,
// usou uma palavra da lista da Loja, ou a conversa passou do número de mensagens.
// Arquivo puro.

import { semAcento } from '../agentes-ia.ts';

export interface MensagemDoBanco {
  id: string;
  de: 'cliente' | 'agente' | 'equipe';
  tipo: string;
  texto: string;
  em: string;
}

export type MotivoAutomatico = 'pediu_pessoa' | 'reclamacao' | 'pagamento' | 'audio_ou_arquivo' | 'muitas_respostas' | 'palavra';

/** Mesmo sem limite escolhido pela Loja, o agente para depois de tantas respostas na mesma conversa. */
export const RESPOSTAS_NO_MAXIMO = 15;

const GENTE = '(?:atendente|atendentes|humano|humana|pessoa|pessoas|gente|alguem|vendedor|vendedora|gerente|responsavel|equipe|consultor|consultora|recepcao|secretaria)';
const PEDIU_PESSOA = [
  new RegExp(`\\b(?:falar|falo|fala|conversar|atendid[oa]|atendimento|tratar|chama|chamar|chame|passa|passar|passe|transfere|transferir|transfira|ligar|liga)\\b[^.!?\\n]{0,30}\\b${GENTE}\\b`),
  /^\W*(?:quero\s+)?(?:um\s+|uma\s+)?(?:atendente|humano|humana|pessoa de verdade|atendimento humano)\W*(?:por favor)?\W*$/,
  /\bnao\s+quero\s+(?:falar\s+com\s+)?(?:robo|bot|maquina|ia)\b/,
];
const RECLAMOU =
  /\b(?:reclama\w*|procon|reclame aqui|absurdo|pessim[oa]|horrivel|vergonha|palhacada|enganad[oa]|enganaram|golpe|processar|advogado|reembolso|estorno|meu dinheiro de volta|insatisfeit[oa]|decepcionad[oa]|com defeito|veio errad[oa]|veio quebrad[oa]|nao chegou|ninguem me responde|pessimo atendimento)\b/;
const PAGOU_OU_QUER_PAGAR = [
  /\b(?:comprovante|ja paguei|fiz o pix|fiz um pix|fiz o pagamento|quero pagar|vou pagar|como (?:eu )?pago|como faco (?:para|pra) pagar|link de pagamento|chave pix|chave do pix|copia e cola|segunda via|2a via)\b/,
  /\b(?:manda|mande|mandar|envia|envie|enviar|passa|passe|gera|gerar|gere)\b[^.!?\n]{0,20}\b(?:pix|boleto|link para pagar|link pra pagar|cobranca)\b/,
];

/** Áudio, foto, vídeo e arquivo: o tipo da linha, ou a marca que o número oficial grava antes de o arquivo chegar. */
export function ehArquivo(m: { tipo: string; texto: string }): boolean {
  if (['audio', 'image', 'video', 'document', 'ptt', 'voice'].includes(m.tipo)) return true;
  return /^\s*\[(?:áudio|audio|arquivo de áudio|imagem|foto|vídeo|video|documento|arquivo)\]/i.test(m.texto);
}

/** Figurinha sozinha não pede resposta. */
export function ehFigurinha(m: { tipo: string; texto: string }): boolean {
  return m.tipo === 'sticker' || /^\s*\[(?:sticker|figurinha)\]\s*$/i.test(m.texto);
}

/** O que o cliente mandou desde a última resposta (do agente ou da equipe). */
export function mensagensNovas(mensagens: MensagemDoBanco[]): MensagemDoBanco[] {
  let i = mensagens.length;
  while (i > 0 && mensagens[i - 1]?.de === 'cliente') i--;
  return mensagens.slice(i);
}

const temPalavra = (texto: string, palavra: string): boolean => {
  const p = semAcento(palavra).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return p.length > 0 && new RegExp(`(?:^|[^a-z0-9])${p}(?:$|[^a-z0-9])`).test(texto);
};

/** null = a IA responde. */
export function detectarPassagem(
  novas: MensagemDoBanco[],
  passagem: { palavras?: unknown; depoisDeMensagens?: unknown } | null | undefined,
  respostasJaDadas: number,
  mensagensDoCliente: number,
): MotivoAutomatico | null {
  if (novas.some(ehArquivo)) return 'audio_ou_arquivo';
  const texto = semAcento(novas.map((m) => m.texto).join('\n'));
  if (PEDIU_PESSOA.some((r) => r.test(texto))) return 'pediu_pessoa';
  if (RECLAMOU.test(texto)) return 'reclamacao';
  if (PAGOU_OU_QUER_PAGAR.some((r) => r.test(texto))) return 'pagamento';
  const palavras = Array.isArray(passagem?.palavras) ? passagem.palavras.filter((p): p is string => typeof p === 'string') : [];
  if (palavras.some((p) => temPalavra(texto, p))) return 'palavra';
  const n = passagem?.depoisDeMensagens;
  if (typeof n === 'number' && n >= 1 && mensagensDoCliente >= Math.min(n, 50)) return 'muitas_respostas';
  return respostasJaDadas >= RESPOSTAS_NO_MAXIMO ? 'muitas_respostas' : null;
}
