// =============================================================================
// Regras puras da função erros-do-site (checkup 2026-12, S11 passo 2).
//
// O navegador manda até 10 registros de erro por vez. Daqui só sai o que está
// numa lista fechada de campos, com o caminho da página limpo e o texto livre
// sem email, telefone, id, chave ou endereço. Quem é a pessoa (e a Conta) vem
// da sessão, nunca do corpo. Testes: src/lib/logging/errosDoSiteServidor.test.ts.
//
// Os limites (60 por hora por pessoa, 20 por hora por origem sem login, 2.000
// por hora no total) moram no banco, em erros_do_site_registrar (migração
// 20270102000003), que conta e grava na mesma transação.
// =============================================================================
import { caminhoLimpo } from '../../../src/lib/logging/caminhoLimpo.ts';
import { limparTextoLivre } from '../../../src/lib/logging/limparTexto.ts';

export const TAMANHO_MAXIMO_DO_CORPO = 16 * 1024;
export const MAXIMO_DE_REGISTROS = 10;

export const CATEGORIAS = [
  'auth', 'api', 'ui', 'database', 'performance', 'security', 'business', 'system',
] as const;
type Categoria = (typeof CATEGORIAS)[number];

export interface RegistroLimpo {
  nivel: 'error' | 'warn';
  categoria: Categoria;
  mensagem: string;
  erro_nome: string | null;
  erro_mensagem: string | null;
  componente: string | null;
  acao: string | null;
  caminho: string;
}

/** A chave de serviço ERROS_DO_SITE_LIGADO: só "true" grava. */
export function errosDoSiteLigado(valor: string | undefined | null): boolean {
  return (valor ?? '').trim().toLowerCase() === 'true';
}

/** A origem do pedido é o próprio site (a mesma lista do CORS)? */
export function origemPermitida(origem: string | null, permitidaPeloCors: string): boolean {
  return !!origem && origem === permitidaPeloCors;
}

/** Só um JWT de sessão identifica a pessoa; a chave publishable não. */
export function pareceJwtDeSessao(cabecalho: string | null): string | null {
  const token = (cabecalho ?? '').replace(/^Bearer\s+/i, '').trim();
  return /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token) ? token : null;
}

/** Primeiro endereço de quem pediu (o mesmo jeito do track-login). */
export function ipDoPedido(h: Headers): string | null {
  const xff = h.get('x-forwarded-for')?.split(',')[0]?.trim();
  return xff || h.get('cf-connecting-ip') || h.get('x-real-ip') || null;
}

/** Família e versão principal do navegador, nada além (até 120 letras). */
export function navegadorDoUA(ua: string | null): string | null {
  if (!ua) return null;
  const regras: Array<[string, RegExp]> = [
    ['Edge', /Edg(?:e|A|iOS)?\/(\d+)/],
    ['Opera', /OPR\/(\d+)/],
    ['Samsung Internet', /SamsungBrowser\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Safari', /Version\/(\d+)[\d.]* (?:Mobile\/\S+ )?Safari\//],
  ];
  let nome = 'Outro navegador';
  for (const [n, re] of regras) {
    const m = re.exec(ua);
    if (m) { nome = `${n} ${m[1]}`; break; }
  }
  const sistema = /Android/.test(ua) ? 'Android'
    : /iPhone|iPad|iPod/.test(ua) ? 'iOS'
    : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'macOS'
    : /Linux/.test(ua) ? 'Linux'
    : null;
  return (sistema ? `${nome}, ${sistema}` : nome).slice(0, 120);
}

function textoCurto(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[^\p{L}\p{N} ._:/-]/gu, '').trim();
  return s ? s.slice(0, max) : null;
}

/**
 * O corpo `{ registros: [...] }` vira a lista limpa. Corpo fora do formato
 * vira lista vazia (a função responde 204 do mesmo jeito). Nível que não é
 * error ou warn, categoria fora da lista e registro sem mensagem saem.
 */
export function normalizarLote(corpo: unknown): RegistroLimpo[] {
  if (!corpo || typeof corpo !== 'object') return [];
  const registros = (corpo as { registros?: unknown }).registros;
  if (!Array.isArray(registros)) return [];
  const saida: RegistroLimpo[] = [];
  for (const r of registros.slice(0, MAXIMO_DE_REGISTROS)) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (o.nivel !== 'error' && o.nivel !== 'warn') continue;
    const categoria = CATEGORIAS.includes(o.categoria as Categoria) ? (o.categoria as Categoria) : 'system';
    const mensagem = limparTextoLivre(o.mensagem, 300);
    if (!mensagem) continue;
    saida.push({
      nivel: o.nivel,
      categoria,
      mensagem,
      erro_nome: textoCurto(o.erro_nome, 80),
      erro_mensagem: limparTextoLivre(o.erro_mensagem, 500),
      componente: textoCurto(o.componente, 80),
      acao: textoCurto(o.acao, 80),
      caminho: caminhoLimpo(typeof o.caminho === 'string' ? o.caminho : '/'),
    });
  }
  return saida;
}

/** Hash do endereço com o dia e um sal do servidor: serve só para o limite. */
export async function hashDaOrigem(ip: string | null, dia: string, sal: string): Promise<string | null> {
  if (!ip || !sal) return null;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${dia}:${ip}:${sal}`));
  return Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
