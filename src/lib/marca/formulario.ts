/**
 * Regras do formulário de marca (Administração › Marcas). As mesmas regras
 * estão na tabela `marcas` (migrações 20261127000001 e 20261127000002); aqui
 * elas viram frase antes de chegar ao banco. Os domínios têm janela própria
 * desde a F2 (DominiosDaMarca), porque cada um passa pelo Vercel.
 */
import { normalizarHex } from '@/lib/cores/tintaLegivel';

export interface DadosDaMarca {
  nome: string;
  cor_primaria: string;
  cor_secundaria: string;
  email_suporte: string;
  whatsapp_suporte: string;
  logo_path: string | null;
  logo_escuro_path: string | null;
  icone_path: string | null;
  /** Site da própria Revenda (https). Vazio = o "Voltar ao início" do login some. */
  site_url: string;
  /** Termos de Uso da própria Revenda (https). Sem ele a marca não liga. */
  termos_url: string;
  ativa: boolean;
}

export type CampoDaMarca = 'nome' | 'cor_primaria' | 'cor_secundaria' | 'email_suporte' | 'whatsapp_suporte' | 'site_url' | 'termos_url';

export const TIPOS_DE_IMAGEM = ['image/png', 'image/jpeg', 'image/webp', 'image/x-icon', 'image/vnd.microsoft.icon'];
export const TAMANHO_MAXIMO_DA_IMAGEM = 1024 * 1024;

/**
 * "HTTPS://WWW.Empresa.com.br/" → "https://www.empresa.com.br". O que não é
 * endereço volta como veio (a validação diz o que está errado).
 */
export function normalizarSite(texto: string): string {
  const t = texto.trim();
  if (!t) return '';
  try {
    const u = new URL(t);
    if (u.protocol !== 'https:') return t;
    return `${u.origin}${u.pathname === '/' ? '' : u.pathname}${u.search}${u.hash}`;
  } catch {
    return t;
  }
}

/** Os erros do formulário, campo a campo. Vazio = pode salvar. */
export function validarMarca(dados: DadosDaMarca): Partial<Record<CampoDaMarca, string>> {
  const erros: Partial<Record<CampoDaMarca, string>> = {};
  const nome = dados.nome.trim();
  if (nome.length < 2 || nome.length > 40) erros.nome = 'O nome da marca tem de 2 a 40 letras.';
  if (!normalizarHex(dados.cor_primaria) || !/^#[0-9a-f]{6}$/i.test(dados.cor_primaria.trim())) {
    erros.cor_primaria = 'Use um código de cor como #1e6fd9.';
  }
  if (!normalizarHex(dados.cor_secundaria) || !/^#[0-9a-f]{6}$/i.test(dados.cor_secundaria.trim())) {
    erros.cor_secundaria = 'Use um código de cor como #f59e0b.';
  }
  const email = dados.email_suporte.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) {
    erros.email_suporte = 'Informe o email de suporte da Revenda (os clientes dela falam com ela).';
  }
  const wa = dados.whatsapp_suporte.trim();
  if (wa && !/^https:\/\/(wa\.me|api\.whatsapp\.com)\/[A-Za-z0-9/?=&%._+-]{1,200}$/.test(wa)) {
    erros.whatsapp_suporte = 'Use um link do WhatsApp, como https://wa.me/5511999999999.';
  }
  const site = normalizarSite(dados.site_url);
  // A mesma regra de marcas_site_url_formato (migração 20261127000002).
  if (site && (site.length > 200 || !/^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?(\/[^\s<>"]*)?$/.test(site))) {
    erros.site_url = 'Use o endereço completo do site, começando com https://, como https://www.suaempresa.com.br.';
  }
  const termos = normalizarSite(dados.termos_url);
  // As mesmas regras de marcas_termos_url_formato e marcas_ativa_so_com_termos (20270105000001).
  if (termos && (termos.length > 300 || !/^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?(\/[^\s<>"]*)?$/.test(termos))) {
    erros.termos_url = 'Use o endereço completo da página dos Termos, começando com https://, como https://www.suaempresa.com.br/termos.';
  } else if (/^https:\/\/([a-z0-9-]+\.)*convoflow\.com\.br([:/]|$)/.test(termos)) {
    erros.termos_url = 'Use os Termos da própria Revenda. Os do ConvoFlow não servem para os clientes dela.';
  } else if (!termos && dados.ativa) {
    erros.termos_url = 'A marca ligada precisa do endereço dos Termos de Uso da Revenda.';
  }
  return erros;
}

/** A marca está desligada por falta do endereço dos Termos? */
export function desligadaPorFaltaDosTermos(marca: { ativa: boolean; termos_url?: string | null }): boolean {
  return !marca.ativa && !(marca.termos_url ?? '').trim();
}

/** Erro do banco ao salvar → frase para a tela. */
export function mensagemDoErroDaMarca(erro: { code?: string; message?: string } | null | undefined): string {
  if (!erro) return 'Não foi possível salvar a marca. Tente de novo.';
  if (erro.code === '42501') return 'Só o Superadmin edita marcas.';
  // As duas recusas dos Termos já vêm prontas do banco.
  if (erro.code === '23514' && /Termos de Uso/.test(erro.message ?? '') && !/constraint/i.test(erro.message ?? '')) return erro.message as string;
  if (erro.code === '23514') return 'Algum campo não passou na regra do banco. Confira cores, email e site.';
  return 'Não foi possível salvar a marca. Tente de novo.';
}

/** Caminho do arquivo no balde `marcas`: sempre dentro da pasta da Revenda. */
export function caminhoDaImagem(revendaId: string, tipo: 'logo-claro' | 'logo-escuro' | 'icone', arquivo: File): string {
  const ext = arquivo.type === 'image/jpeg' ? 'jpg'
    : arquivo.type === 'image/webp' ? 'webp'
    : arquivo.type.includes('icon') ? 'ico'
    : 'png';
  return `${revendaId}/${tipo}-${Date.now()}.${ext}`;
}

/** Por que a imagem não serve; `null` quando serve. */
export function problemaDaImagem(arquivo: File): string | null {
  if (!TIPOS_DE_IMAGEM.includes(arquivo.type)) return 'Use PNG, JPG, WEBP ou ICO. SVG não é aceito.';
  if (arquivo.size > TAMANHO_MAXIMO_DA_IMAGEM) return 'A imagem passa de 1 MB.';
  return null;
}
