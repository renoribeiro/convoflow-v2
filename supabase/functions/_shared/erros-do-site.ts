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
    // CSP só entra pelo caminho dele (/api/csp), com a cota dele.
    if (o.acao === ACAO_CSP) continue;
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

// -----------------------------------------------------------------------------
// Relatórios da política de scripts (CSP em modo relatório; S05, checkup
// 2026-12). O navegador manda para /api/csp (vercel.json leva a esta função
// com ?csp=1), sem login. Dos dois formatos (report-uri: {"csp-report": {...}};
// Reporting API: [{type: "csp-violation", body: {...}}]) sai só:
//   - a diretiva (script-src, connect-src...);
//   - a ORIGEM do que seria bloqueado (https://host), ou a palavra do caso
//     (inline, eval, data, blob); nunca o caminho nem a busca do endereço;
//   - o caminho limpo da página (caminhoLimpo).
// Trecho do script, arquivo, linha, referrer e a política inteira não saem.
// Bloqueio vindo de extensão do navegador é descartado. Repetido no mesmo
// pedido entra uma vez. Limites próprios no banco (20270103000001).
// -----------------------------------------------------------------------------

export const ACAO_CSP = 'csp';

const PALAVRAS_DO_CSP = new Set(['inline', 'eval', 'data', 'blob', 'self', 'wasm-eval', 'trusted-types-policy', 'trusted-types-sink']);
const EXTENSAO = /^(chrome|moz|safari-web|safari|ms-browser)-extension:|^(chrome|about|resource|webkit-masked-url):/i;

/** Origem do que seria bloqueado, ou a palavra do caso; null = descartar. */
export function origemBloqueada(valor: unknown): string | null {
  if (typeof valor !== 'string') return 'desconhecido';
  const v = valor.trim();
  if (!v) return 'inline';
  if (EXTENSAO.test(v)) return null;
  const palavra = v.toLowerCase().replace(/:$/, '');
  if (PALAVRAS_DO_CSP.has(palavra)) return palavra;
  try {
    const u = new URL(v);
    if (u.protocol === 'http:' || u.protocol === 'https:' || u.protocol === 'wss:' || u.protocol === 'ws:') {
      return `${u.protocol}//${u.host}`.slice(0, 120);
    }
    return u.protocol.replace(/:$/, '').slice(0, 30) || 'desconhecido';
  } catch {
    return 'desconhecido';
  }
}

function diretivaLimpa(v: unknown): string {
  if (typeof v !== 'string') return 'desconhecida';
  const d = v.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  return /^[a-z-]{3,40}$/.test(d) ? d : 'desconhecida';
}

/** Corpo de relatório de CSP (um dos dois formatos) → registros limpos. */
export function normalizarRelatorioCsp(corpo: unknown): RegistroLimpo[] {
  const brutos: Array<Record<string, unknown>> = [];
  if (Array.isArray(corpo)) {
    for (const r of corpo) {
      if (r && typeof r === 'object' && (r as { type?: unknown }).type === 'csp-violation') {
        const b = (r as { body?: unknown }).body;
        if (b && typeof b === 'object') {
          const o = b as Record<string, unknown>;
          brutos.push({
            diretiva: o.effectiveDirective ?? o.violatedDirective,
            bloqueado: o.blockedURL ?? o.blockedURI,
            pagina: o.documentURL ?? (r as { url?: unknown }).url,
            disposicao: o.disposition,
          });
        }
      }
    }
  } else if (corpo && typeof corpo === 'object' && (corpo as Record<string, unknown>)['csp-report']) {
    const o = (corpo as Record<string, unknown>)['csp-report'] as Record<string, unknown>;
    if (o && typeof o === 'object') {
      brutos.push({
        diretiva: o['effective-directive'] ?? o['violated-directive'],
        bloqueado: o['blocked-uri'],
        pagina: o['document-uri'],
        disposicao: o.disposition,
      });
    }
  }

  const saida: RegistroLimpo[] = [];
  const vistos = new Set<string>();
  for (const b of brutos) {
    if (saida.length >= MAXIMO_DE_REGISTROS) break;
    if (b.disposicao === 'enforce') continue; // a política é só relatório
    const origem = origemBloqueada(b.bloqueado);
    if (origem === null) continue;
    const diretiva = diretivaLimpa(b.diretiva);
    const caminho = caminhoLimpo(typeof b.pagina === 'string' ? b.pagina : '/');
    const chave = `${diretiva}|${origem}|${caminho}`;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push({
      nivel: 'warn',
      categoria: 'security',
      mensagem: `CSP: ${diretiva} bloquearia ${origem}`.slice(0, 300),
      erro_nome: 'csp',
      erro_mensagem: null,
      componente: diretiva,
      acao: ACAO_CSP,
      caminho,
    });
  }
  return saida;
}

/** O corpo veio com o tipo de um relatório de CSP? */
export function ehTipoDeRelatorioCsp(contentType: string | null): boolean {
  const t = (contentType ?? '').toLowerCase();
  return t.includes('application/csp-report') || t.includes('application/reports+json') || t.includes('application/json');
}
