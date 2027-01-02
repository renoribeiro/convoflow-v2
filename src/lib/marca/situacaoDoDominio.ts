/**
 * A situação de um domínio de marca, como a tela mostra (Revenda F2).
 *
 * Quem decide a situação é o servidor (supabase/functions/_shared/dominios-marca.ts,
 * `decidirSituacao`); a tela só traduz. As duas listas de situações são
 * conferidas iguais em src/lib/marca/dominiosDaMarca.test.ts.
 */
import type { StatusVariant } from '@/components/shared/StatusBadge';

export const SITUACOES_DO_DOMINIO = ['aguardando_dns', 'dns_ok', 'emitindo_certificado', 'pronto', 'erro'] as const;
export type SituacaoDoDominio = (typeof SITUACOES_DO_DOMINIO)[number];

export const ROTULO_DA_SITUACAO: Record<SituacaoDoDominio, string> = {
  aguardando_dns: 'Aguardando DNS',
  dns_ok: 'DNS ok',
  emitindo_certificado: 'Certificado sendo emitido',
  pronto: 'Pronto',
  erro: 'Erro',
};

export const COR_DA_SITUACAO: Record<SituacaoDoDominio, StatusVariant> = {
  aguardando_dns: 'warning',
  dns_ok: 'info',
  emitindo_certificado: 'info',
  pronto: 'success',
  erro: 'danger',
};

/** O que cada situação quer dizer, em uma frase (vai abaixo do selo). */
export const EXPLICACAO_DA_SITUACAO: Record<SituacaoDoDominio, string> = {
  aguardando_dns: 'Crie os registros abaixo no DNS do domínio. O sistema confere sozinho.',
  dns_ok: 'O DNS está certo. Falta o site responder pelo domínio.',
  emitindo_certificado: 'O DNS está certo e o certificado de segurança está sendo emitido.',
  pronto: 'Os clientes desta Revenda já entram por este domínio com a marca dela.',
  erro: 'Algo impede o domínio de funcionar. O motivo está abaixo.',
};

export interface RegistroDoDominio {
  tipo: 'CNAME' | 'A' | 'TXT';
  nome: string;
  nome_completo: string;
  valor: string;
  para_que: string;
}

export interface DominioDaMarca {
  dominio: string;
  marca_id: string;
  situacao: SituacaoDoDominio;
  motivo: string | null;
  registros: RegistroDoDominio[];
  no_vercel: boolean;
  no_login: boolean;
  dns_ok_em: string | null;
  pronto_em: string | null;
  conferido_em: string | null;
  criado_em: string;
}

/** Só o domínio pronto serve a marca. */
export const serveAMarca = (d: Pick<DominioDaMarca, 'situacao'>) => d.situacao === 'pronto';

/** A janela confere sozinha o que ainda não está pronto. */
export const precisaConferir = (d: Pick<DominioDaMarca, 'situacao'>) => d.situacao !== 'pronto';

/** Situação desconhecida (versão nova do servidor) vira "Aguardando DNS", nunca "Pronto". */
export function situacaoSegura(valor: unknown): SituacaoDoDominio {
  return (SITUACOES_DO_DOMINIO as readonly string[]).includes(String(valor)) ? (valor as SituacaoDoDominio) : 'aguardando_dns';
}
