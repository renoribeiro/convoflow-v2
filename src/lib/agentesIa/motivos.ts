/**
 * Por que o Agente de IA passou a conversa para uma pessoa, nas palavras que a
 * equipe lê: no painel de Conversas e no sino. O código do motivo mora em
 * agentes_ia_conversas.motivo.
 *
 * Arquivo puro, sem import de nada: as edge functions leem este mesmo arquivo.
 */
export const MOTIVOS_DA_PASSAGEM = {
  pediu_pessoa: 'O cliente pediu para falar com uma pessoa',
  nao_sabe: 'A resposta não estava no que o agente sabe',
  reclamacao: 'O cliente reclamou',
  pagamento: 'O cliente falou de pagamento',
  audio_ou_arquivo: 'O cliente mandou áudio, foto ou arquivo',
  muitas_respostas: 'A conversa já teve mensagens demais com o agente',
  palavra: 'O cliente usou uma palavra que passa a conversa para a equipe',
  resposta_segurada: 'A resposta do agente foi segurada por segurança',
  falha_da_ia: 'A IA não respondeu',
  teto_atingido: 'A Loja chegou no limite de gasto do mês com a IA',
  fora_da_janela: 'Passaram 24 horas da última mensagem do cliente',
  nao_enviou: 'A mensagem do agente não saiu',
  pessoa_escreveu: 'Uma pessoa da equipe escreveu na conversa',
} as const;

export type MotivoDaPassagem = keyof typeof MOTIVOS_DA_PASSAGEM;

export const fraseDoMotivo = (motivo: string | null | undefined): string =>
  MOTIVOS_DA_PASSAGEM[motivo as MotivoDaPassagem] ?? 'O agente passou a conversa para a equipe';
