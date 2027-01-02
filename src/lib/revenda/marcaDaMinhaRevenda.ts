/**
 * A Revenda de quem está logado e a marca dela, para a tela de bloqueio (F5).
 *
 * Vem de public.marca_da_minha_revenda() (migração 20261127000004): fala só da
 * Conta da própria pessoa e nunca diz se a Revenda está em atraso. A marca é a
 * da CONTA, não a do endereço: um cliente da Alfa que entra pelo endereço do
 * ConvoFlow vê a Alfa no bloqueio, nunca o preço do ConvoFlow.
 *
 * F6 (migração 20261128000002): diz também se a PRÓPRIA Revenda suspendeu a
 * Conta (`contaSuspensa`), para a tela dizer quem suspendeu. O atraso da
 * Revenda continua sem aparecer.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { QUERY_KEYS } from '@/lib/queryClient';

export interface MarcaDaMinhaRevenda {
  /** A Conta é cliente de uma Revenda (com ou sem marca ligada). */
  daRevenda: boolean;
  nome: string | null;
  logoPath: string | null;
  logoEscuroPath: string | null;
  email: string | null;
  whatsapp: string | null;
  /** A Revenda suspendeu esta Conta (F6). */
  contaSuspensa: boolean;
}

export const SEM_REVENDA: MarcaDaMinhaRevenda = Object.freeze({
  daRevenda: false,
  nome: null,
  logoPath: null,
  logoEscuroPath: null,
  email: null,
  whatsapp: null,
  contaSuspensa: false,
});

const EMAIL = /^[^@\s<>"']+@[^@\s<>"']+\.[^@\s<>"']+$/;
const WHATSAPP = /^https:\/\/(wa\.me|api\.whatsapp\.com)\/[A-Za-z0-9/?=&%._+-]{1,200}$/;
const CAMINHO = /^[0-9a-f-]{36}\/[a-z0-9._-]{1,80}$/;

const texto = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() && v.trim().length <= max ? v.trim() : null;

/** Lê a resposta do banco sem confiar nela: o que não tem a forma certa some. */
export function lerMarcaDaMinhaRevenda(raw: unknown): MarcaDaMinhaRevenda {
  const linha = Array.isArray(raw) ? raw[0] : raw;
  if (!linha || typeof linha !== 'object') return SEM_REVENDA;
  const l = linha as Record<string, unknown>;
  if (l.da_revenda !== true) return SEM_REVENDA;
  const email = texto(l.email_suporte, 120);
  const whatsapp = texto(l.whatsapp_suporte, 230);
  const logo = texto(l.logo_path, 120);
  const logoEscuro = texto(l.logo_escuro_path, 120);
  return {
    daRevenda: true,
    nome: texto(l.nome, 40),
    logoPath: logo && CAMINHO.test(logo) ? logo : null,
    logoEscuroPath: logoEscuro && CAMINHO.test(logoEscuro) ? logoEscuro : null,
    email: email && EMAIL.test(email) ? email : null,
    whatsapp: whatsapp && WHATSAPP.test(whatsapp) ? whatsapp : null,
    contaSuspensa: l.conta_suspensa === true,
  };
}

/** Pergunta só quando a tela de bloqueio aparece (quem chama decide `ativo`). */
export function useMarcaDaMinhaRevenda(ativo: boolean) {
  const { profile } = useTenant();
  const usuario = (profile?.user_id as string | null | undefined) ?? null;
  return useQuery({
    queryKey: [QUERY_KEYS.TENANT, 'marca-da-minha-revenda', usuario],
    enabled: ativo && !!usuario,
    retry: 1,
    retryDelay: 400,
    queryFn: async (): Promise<MarcaDaMinhaRevenda> => {
      const { data, error } = await supabase.rpc('marca_da_minha_revenda' as never);
      if (error) throw error;
      return lerMarcaDaMinhaRevenda(data);
    },
  });
}

/** Endereço público de um arquivo do balde `marcas` (o login já mostra o logo sem login). */
export function urlDoArquivoDaMarca(caminho: string | null): string | null {
  return caminho ? supabase.storage.from('marcas').getPublicUrl(caminho).data.publicUrl : null;
}
