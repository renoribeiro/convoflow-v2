/**
 * Frases do cartão "Mensagens não gravadas" (Administração › Configurações).
 * Os motivos são os que os webhooks gravam em public.mensagens_ignoradas
 * (supabase/functions/_shared/mensagem-ignorada.ts). Motivo novo sem frase
 * aparece com o código, nunca some.
 */
export interface LinhaDoResumo {
  provedor: string;
  motivo: string;
  situacao: string;
  total: number | string;
  ultima: string | null;
}

export const NOME_DO_PROVEDOR: Record<string, string> = {
  evolution: 'QR Code',
  waha: 'WAHA',
  meta: 'API Oficial',
};

export const NOME_DA_SITUACAO: Record<string, string> = {
  ignorada: 'ignorada',
  pendente: 'tentando de novo',
  resolvida: 'gravada depois',
  sem_solucao: 'sem solução',
};

export const FRASE_DO_MOTIVO: Record<string, string> = {
  lid_sem_telefone: 'Endereço novo do WhatsApp (LID) sem o telefone',
  alt_do_proprio_numero: 'Enviada do celular para endereço LID, telefone ainda desconhecido',
  numero_da_instancia: 'Endereço igual ao do próprio número',
  sem_telefone: 'Sem telefone no endereço',
  sem_remote_jid: 'Sem endereço',
  sem_remetente: 'Sem remetente',
  sem_id: 'Sem identificador da mensagem',
  grupo: 'Mensagem de grupo',
  status: 'Status (stories)',
  canal: 'Canal do WhatsApp',
  tipo_sem_conteudo: 'Tipo sem conteúdo (reação, aviso do sistema)',
  contato_nao_gravado: 'O contato não pôde ser gravado',
  erro_ao_gravar: 'Erro ao gravar',
  enviada_pelo_celular: 'Enviada pelo celular (WAHA ainda não grava)',
  eco_do_celular: 'Enviada pelo celular (API Oficial ainda não grava)',
  meta_sem_telefone: 'Pessoa que usa nome de usuário, sem telefone',
};

export function fraseDoMotivo(motivo: string): string {
  return FRASE_DO_MOTIVO[motivo] ?? motivo;
}
