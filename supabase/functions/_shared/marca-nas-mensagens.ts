// =============================================================================
// marca-nas-mensagens — a marca nos emails e nas mensagens de WhatsApp que o
// sistema manda em nome próprio (Revenda, fase F3). UMA fonte para todos:
// email de login (email-de-acesso), relatório por email e por WhatsApp
// (report-core). Nenhum texto de marca fixo fora daqui e de
// src/lib/marca/padrao.ts.
//
// A REGRA
//   - A marca é a da CONTA da pessoa (pela Revenda dela), não a do endereço em
//     que ela está. Loja herda da Conta. Conta sem Revenda, marca desligada ou
//     pessoa sem Conta (superadmin): ConvoFlow.
//   - Os links abrem no domínio PRONTO da marca (marca_dominios.situacao =
//     'pronto', F2). Marca sem domínio pronto: os links abrem no endereço do
//     ConvoFlow, e o nome, o logo e as cores continuam os da marca.
//   - O endereço de envio é sempre o do ConvoFlow (o domínio verificado no
//     provedor de email). Muda o nome que aparece no "De:" e a resposta vai
//     para o email de suporte da marca (a Revenda dá o suporte).
//
// DE ONDE VÊM OS DADOS
//   Banco: public.marca_da_conta(uuid) e public.marca_do_usuario(uuid, uuid)
//   (migração 20261127000003, só service_role), em cima das tabelas da F1.
//   Marca padrão: src/lib/marca/padrao.ts. Cores: src/lib/marca/cores.ts, a
//   mesma regra de contraste das telas.
//
// Arquivo puro (sem Deno e sem import por URL): o Vitest testa em
// src/lib/marca/marcaNasMensagens.test.ts.
// =============================================================================

import { calcularCoresDaMarca } from '../../../src/lib/marca/cores.ts';
import {
  EMAIL_SUPORTE_CONVOFLOW,
  NOME_CONVOFLOW,
  SITE_CONVOFLOW,
} from '../../../src/lib/marca/padrao.ts';

/** A linha que o banco devolve (marca_da_conta / marca_do_usuario). */
export interface LinhaDaMarcaNaMensagem {
  nome: string | null;
  logo_path: string | null;
  cor_primaria: string | null;
  cor_secundaria: string | null;
  email_suporte: string | null;
  dominio: string | null;
}

/** As cores de um email. Hex, sempre com contraste de leitura. */
export interface PaletaDoEmail {
  fundo: string;
  cartao: string;
  borda: string;
  texto: string;
  apagado: string;
  botao: string;
  textoDoBotao: string;
  /** Links e detalhes na cor da marca, legíveis sobre o cartão branco. */
  destaque: string;
}

export interface MarcaNaMensagem {
  /** true só para o ConvoFlow. */
  padrao: boolean;
  nome: string;
  /** Endereço público do logo (tema claro) ou null (o email escreve o nome). */
  logoUrl: string | null;
  /** Base dos links: "https://dominio", sem barra no fim. */
  site: string;
  /** true quando os links abrem no domínio da própria marca. */
  noDominioDaMarca: boolean;
  emailSuporte: string;
  paleta: PaletaDoEmail;
}

export interface ContextoDaMarca {
  /** Endereço do projeto Supabase (o logo mora no balde público `marcas`). */
  supabaseUrl: string;
  /** Site do ConvoFlow neste ambiente (segredo APP_URL). Vazio: SITE_CONVOFLOW. */
  siteConvoFlow?: string | null;
}

/** As cores dos emails do ConvoFlow (as mesmas dos modelos docs/email_*.html). */
export const PALETA_CONVOFLOW: PaletaDoEmail = Object.freeze({
  fundo: '#F9F9ED',
  cartao: '#FFFFFF',
  borda: '#E6E6D3',
  texto: '#211E0B',
  apagado: '#49511D',
  botao: '#DAE27C',
  textoDoBotao: '#211E0B',
  destaque: '#211E0B',
});

/** Neutros dos emails de uma Revenda: nada do creme e do verde do ConvoFlow. */
const NEUTROS_DA_REVENDA = Object.freeze({
  fundo: '#F4F4F5',
  cartao: '#FFFFFF',
  borda: '#E4E4E7',
  texto: '#18181B',
  apagado: '#52525B',
});

const BALDE = 'marcas';

function semBarraNoFim(url: string): string {
  return url.replace(/\/+$/, '');
}

/** Site do ConvoFlow neste ambiente: só https (ou localhost), senão o padrão. */
export function siteDoConvoFlow(ctx: ContextoDaMarca): string {
  const bruto = (ctx.siteConvoFlow ?? '').trim();
  if (/^https:\/\/[^\s/]+/i.test(bruto) || /^http:\/\/localhost(:\d+)?(\/|$)/i.test(bruto)) {
    try {
      return semBarraNoFim(new URL(bruto).origin);
    } catch {
      /* cai no padrão */
    }
  }
  return SITE_CONVOFLOW;
}

export function marcaConvoFlow(ctx: ContextoDaMarca): MarcaNaMensagem {
  return {
    padrao: true,
    nome: NOME_CONVOFLOW,
    logoUrl: null,
    site: siteDoConvoFlow(ctx),
    noDominioDaMarca: false,
    emailSuporte: EMAIL_SUPORTE_CONVOFLOW,
    paleta: PALETA_CONVOFLOW,
  };
}

/** Endereço público de um arquivo do balde `marcas`, cada pedaço codificado. */
export function urlDoLogo(supabaseUrl: string, caminho: string | null): string | null {
  const c = (caminho ?? '').trim();
  if (!c || c.includes('..') || c.startsWith('/') || !supabaseUrl) return null;
  const pedacos = c.split('/').map((p) => encodeURIComponent(p)).join('/');
  return `${semBarraNoFim(supabaseUrl)}/storage/v1/object/public/${BALDE}/${pedacos}`;
}

/** Domínio pronto vindo do banco → "https://dominio", ou null se não serve. */
function siteDoDominio(dominio: string | null): string | null {
  const d = (dominio ?? '').trim().toLowerCase();
  // Só nome de domínio: letras, números, hífen e ponto. Nada de porta, barra ou espaço.
  if (!/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d)) return null;
  return `https://${d}`;
}

/**
 * A marca de uma mensagem, a partir da linha do banco. Linha vazia ou
 * estranha (sem nome, sem cores válidas) vira ConvoFlow: na dúvida, a marca
 * do produto, nunca a de outra Revenda.
 */
export function marcaNaMensagem(
  linha: LinhaDaMarcaNaMensagem | null | undefined,
  ctx: ContextoDaMarca,
): MarcaNaMensagem {
  const nome = typeof linha?.nome === 'string' ? linha.nome.trim() : '';
  const cores = linha && nome
    ? calcularCoresDaMarca(String(linha.cor_primaria ?? ''), String(linha.cor_secundaria ?? ''))
    : null;
  if (!linha || !nome || !cores) return marcaConvoFlow(ctx);

  const siteDaMarca = siteDoDominio(linha.dominio);
  const email = typeof linha.email_suporte === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(linha.email_suporte.trim())
    ? linha.email_suporte.trim()
    : EMAIL_SUPORTE_CONVOFLOW;

  return {
    padrao: false,
    nome,
    logoUrl: urlDoLogo(ctx.supabaseUrl, linha.logo_path),
    site: siteDaMarca ?? siteDoConvoFlow(ctx),
    noDominioDaMarca: siteDaMarca !== null,
    emailSuporte: email,
    paleta: {
      ...NEUTROS_DA_REVENDA,
      botao: cores.primaria.fundo,
      textoDoBotao: cores.primaria.textoSobreFundo,
      destaque: cores.primaria.tintaClara,
    },
  };
}

/** Link absoluto na base da marca. `caminho` começa com "/". */
export function linkDaMarca(marca: MarcaNaMensagem, caminho: string): string {
  return `${marca.site}${caminho.startsWith('/') ? caminho : `/${caminho}`}`;
}

/** "Equipe ConvoFlow" / "Equipe Alfa Atende": a assinatura das mensagens do sistema. */
export function assinaturaDaMarca(marca: Pick<MarcaNaMensagem, 'nome'>): string {
  return `Equipe ${marca.nome}`;
}

/** Nome seguro para o cabeçalho "De:" (sem aspas, sinais de endereço ou quebra de linha). */
function nomeParaCabecalho(nome: string): string {
  return nome.replace(/[\r\n"\\<>,;:@]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
}

/**
 * O remetente com o nome da marca. Recebe o remetente configurado
 * ("ConvoFlow <acesso@...>" ou só "acesso@...") e troca só o nome: o
 * endereço continua o verificado no provedor. Na marca ConvoFlow o remetente
 * sai exatamente como está configurado (igual a antes da F3).
 */
export function remetenteComMarca(remetente: string, marca: Pick<MarcaNaMensagem, 'nome' | 'padrao'>): string {
  const r = remetente.trim();
  if (marca.padrao) return r;
  const m = /<([^<>\s]+@[^<>\s]+)>\s*$/.exec(r);
  const endereco = m ? m[1] : r;
  const nome = nomeParaCabecalho(marca.nome) || NOME_CONVOFLOW;
  return `${nome} <${endereco}>`;
}

/** Para onde vai a resposta: o suporte da Revenda. ConvoFlow: como antes (sem). */
export function responderParaDaMarca(marca: Pick<MarcaNaMensagem, 'padrao' | 'emailSuporte'>): string | undefined {
  return marca.padrao ? undefined : marca.emailSuporte;
}

/** Escapa texto antes de pôr no HTML do email. */
export function escaparHtml(valor: string): string {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ── Banco ────────────────────────────────────────────────────────────────────

/** Cliente mínimo: só `rpc` (o dublê dos testes também serve). */
export interface BancoDaMarca {
  // deno-lint-ignore no-explicit-any
  rpc?(fn: string, args: Record<string, unknown>): any;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function primeiraLinha(data: unknown): LinhaDaMarcaNaMensagem | null {
  const l = Array.isArray(data) ? data[0] : data;
  if (!l || typeof l !== 'object') return null;
  return l as LinhaDaMarcaNaMensagem;
}

/**
 * Marca de uma Conta ou Loja. Erro do banco vira ConvoFlow (registrado por
 * quem chama, se quiser): mensagem sem marca é melhor que mensagem nenhuma,
 * e nunca sai com a marca de outra Revenda.
 */
export async function buscarMarcaDaConta(
  db: BancoDaMarca,
  tenantId: string | null | undefined,
  ctx: ContextoDaMarca,
): Promise<MarcaNaMensagem> {
  if (!tenantId || !UUID.test(tenantId) || typeof db.rpc !== 'function') return marcaConvoFlow(ctx);
  try {
    const { data, error } = await db.rpc('marca_da_conta', { p_tenant: tenantId });
    if (error) return marcaConvoFlow(ctx);
    return marcaNaMensagem(primeiraLinha(data), ctx);
  } catch {
    return marcaConvoFlow(ctx);
  }
}

/**
 * Marca de uma pessoa: a do perfil dela. `dica` é o tenant_id que o servidor
 * gravou no convite (user_metadata), usado SÓ quando a pessoa ainda não tem
 * perfil (o email do convite sai antes de o perfil ficar visível). Com
 * perfil, a dica é ignorada: user_metadata a própria pessoa pode mudar.
 */
export async function buscarMarcaDoUsuario(
  db: BancoDaMarca,
  userId: string | null | undefined,
  dica: string | null | undefined,
  ctx: ContextoDaMarca,
): Promise<MarcaNaMensagem> {
  if (!userId || !UUID.test(userId) || typeof db.rpc !== 'function') return marcaConvoFlow(ctx);
  try {
    const { data, error } = await db.rpc('marca_do_usuario', {
      p_user: userId,
      p_tenant_dica: dica && UUID.test(dica) ? dica : null,
    });
    if (error) return marcaConvoFlow(ctx);
    return marcaNaMensagem(primeiraLinha(data), ctx);
  } catch {
    return marcaConvoFlow(ctx);
  }
}

/** O contexto a partir dos segredos da função (SUPABASE_URL e APP_URL). */
export function contextoDoAmbiente(getEnv: (k: string) => string | undefined): ContextoDaMarca {
  return { supabaseUrl: getEnv('SUPABASE_URL') ?? '', siteConvoFlow: getEnv('APP_URL') ?? null };
}
