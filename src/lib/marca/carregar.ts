/**
 * Descobre a marca pelo domínio, antes de o site aparecer.
 *
 * - Domínio do ConvoFlow: marca padrão na hora, sem pedido ao banco.
 * - Outro domínio: pergunta à função pública `marca_do_dominio` (só nome,
 *   logo, ícone e cores). Com resposta guardada da visita anterior, o site
 *   abre com ela e confere em segundo plano; sem, espera até 3 segundos.
 *   Desconhecido, erro ou demora: ConvoFlow.
 * - Depois do login, busca o suporte da marca (`marca_suporte_do_dominio`,
 *   só para quem está logado).
 */
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { definirNomeDoSite } from '@/lib/pagina/tituloDaAba';
import { avisosComAMarca } from './avisos';
import { definirMarca, definirSuporte, marcaAtual } from './atual';
import { dominioDoConvoFlow, normalizarDominio } from './dominio';
import { MARCA_PADRAO, type Marca } from './padrao';
import { aplicarMarcaNaPagina } from './pagina';

const ESPERA_MAXIMA_MS = 3000;
const BALDE = 'marcas';

export interface LinhaDaMarca {
  nome: string;
  logo_path: string | null;
  logo_escuro_path: string | null;
  icone_path: string | null;
  cor_primaria: string;
  cor_secundaria: string;
  /** Desde a F2 (20261127000002). Guardado de visita antiga pode vir sem. */
  site_url?: string | null;
  /** Desde a 20270105000001. Guardado de visita antiga pode vir sem. */
  termos_url?: string | null;
}

const chaveDoCache = (dominio: string) => `convoflow-marca:${dominio}`;

function enderecoDoArquivo(caminho: string | null): string | null {
  if (!caminho) return null;
  return supabase.storage.from(BALDE).getPublicUrl(caminho).data.publicUrl;
}

/** Linha da função pública → marca do site. */
export function marcaDaLinha(l: LinhaDaMarca): Marca {
  const logoClaro = enderecoDoArquivo(l.logo_path);
  return {
    padrao: false,
    nome: l.nome,
    logoClaro,
    logoEscuro: enderecoDoArquivo(l.logo_escuro_path) ?? logoClaro,
    icone: enderecoDoArquivo(l.icone_path),
    corPrimaria: l.cor_primaria,
    corSecundaria: l.cor_secundaria,
    site: /^https:\/\//i.test(l.site_url ?? '') ? (l.site_url as string) : null,
    termos: /^https:\/\//i.test(l.termos_url ?? '') ? (l.termos_url as string) : null,
    suporte: { email: null, whatsapp: null },
  };
}

function lerCache(dominio: string): LinhaDaMarca | null {
  try {
    const bruto = window.localStorage.getItem(chaveDoCache(dominio));
    return bruto ? (JSON.parse(bruto) as LinhaDaMarca) : null;
  } catch {
    return null;
  }
}

function gravarCache(dominio: string, linha: LinhaDaMarca | null): void {
  try {
    if (linha) window.localStorage.setItem(chaveDoCache(dominio), JSON.stringify(linha));
    else window.localStorage.removeItem(chaveDoCache(dominio));
  } catch {
    /* navegador sem armazenamento: só perde o atalho da próxima visita */
  }
}

/** Pergunta ao banco. `undefined` = não deu para saber (erro, demora). */
export async function buscarMarca(dominio: string): Promise<LinhaDaMarca | null | undefined> {
  const pedido = supabase
    .rpc('marca_do_dominio' as never, { p_dominio: dominio } as never)
    .then(({ data, error }) => {
      if (error) throw error;
      const linhas = (data ?? []) as unknown as LinhaDaMarca[];
      return linhas[0] ?? null;
    });
  const demora = new Promise<undefined>((r) => setTimeout(() => r(undefined), ESPERA_MAXIMA_MS));
  try {
    return await Promise.race([pedido, demora]);
  } catch (erro) {
    logger.warn('Marca do domínio: o banco não respondeu; segue como ConvoFlow', { erro: String(erro) });
    return undefined;
  }
}

function usar(linha: LinhaDaMarca | null): void {
  const marca = linha ? marcaDaLinha(linha) : MARCA_PADRAO;
  definirMarca(marca);
  aplicarMarcaNaPagina(marca);
  definirNomeDoSite(marca.nome);
  avisosComAMarca();
}

async function buscarSuporte(dominio: string): Promise<void> {
  if (marcaAtual().padrao) return;
  const { data, error } = await supabase.rpc('marca_suporte_do_dominio' as never, { p_dominio: dominio } as never);
  if (error) {
    logger.warn('Suporte da marca não carregou', { erro: error.message });
    return;
  }
  const linha = ((data ?? []) as unknown as Array<{ email_suporte: string; whatsapp_suporte: string | null }>)[0];
  if (linha) definirSuporte({ email: linha.email_suporte, whatsapp: linha.whatsapp_suporte });
}

/**
 * Chamada uma vez, antes de desenhar o site (src/main.tsx). Nunca falha:
 * qualquer problema vira a marca padrão.
 */
export async function iniciarMarca(host: string = window.location.hostname): Promise<void> {
  const dominio = normalizarDominio(host);
  if (!dominio || dominioDoConvoFlow(dominio)) return;

  const guardada = lerCache(dominio);
  if (guardada) {
    usar(guardada);
    void buscarMarca(dominio).then((nova) => {
      if (nova === undefined) return;
      gravarCache(dominio, nova);
      if (JSON.stringify(nova) !== JSON.stringify(guardada)) usar(nova);
    });
  } else {
    const nova = await buscarMarca(dominio);
    if (nova !== undefined) gravarCache(dominio, nova);
    if (nova) usar(nova);
  }

  if (marcaAtual().padrao) return;
  supabase.auth.onAuthStateChange((evento, sessao) => {
    if (sessao && (evento === 'INITIAL_SESSION' || evento === 'SIGNED_IN')) {
      // Fora do callback do auth (o cliente do Supabase pede isso).
      setTimeout(() => void buscarSuporte(dominio), 0);
    }
  });
}
