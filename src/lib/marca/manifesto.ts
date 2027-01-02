/**
 * O manifesto do app instalado (nome e ícone na tela inicial do celular)
 * servido por domínio: a função do site `api/manifesto` (F7, 30/11/2026).
 *
 * POR QUE NO SERVIDOR: até a F6 o domínio da Revenda recebia o manifesto como
 * endereço `data:` montado no navegador. O Android guarda o endereço do
 * manifesto quando instala e volta nele de tempos em tempos para atualizar o
 * nome e o ícone; um `data:` não dá para buscar de novo, e os tamanhos do
 * ícone eram chutados. Agora o domínio da Revenda aponta para
 * `/api/manifesto`, no próprio domínio.
 *
 * A REGRA
 *   - A marca vem do domínio do pedido (cabeçalho Host), NUNCA de um
 *     parâmetro: um domínio não consegue pedir o manifesto de outra marca.
 *   - Domínio do ConvoFlow ou desconhecido: o manifesto do ConvoFlow, igual ao
 *     do build (o vite.config.ts usa este mesmo objeto).
 *   - Domínio de Revenda com o banco fora do ar: 503 (o navegador tenta de
 *     novo). Nunca cai no ConvoFlow: o app instalado de um cliente da
 *     Revenda não pode virar ConvoFlow.
 *   - Ícone: o da marca, com o tamanho lido do próprio arquivo (PNG, WEBP,
 *     JPEG, ICO). Sem ícone: sem ícones (nunca o do ConvoFlow).
 *
 * Arquivo puro, com imports relativos: a função do site importa.
 */
import { calcularCoresDaMarca } from './cores.ts';
import { dominioDoConvoFlow, normalizarDominio } from './dominio.ts';

/** O manifesto do ConvoFlow (o do build; vite.config.ts lê daqui). */
export const MANIFESTO_CONVOFLOW = {
  name: 'ConvoFlow: atendimento e vendas pelo WhatsApp',
  short_name: 'ConvoFlow',
  description: 'Atendimento, funil de vendas, chatbots e campanhas pelo WhatsApp, num lugar só.',
  theme_color: '#DAE27C',
  background_color: '#F9F9ED',
  display: 'standalone',
  orientation: 'portrait',
  scope: '/',
  start_url: '/',
  icons: [
    { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
  ],
} as const;

/** O endereço que o domínio da Revenda usa no <link rel="manifest">. */
export const ENDERECO_DO_MANIFESTO = '/api/manifesto';

/** O que a função pública `marca_do_dominio` devolve (só campos seguros). */
export interface MarcaDoManifesto {
  nome: string;
  icone_path: string | null;
  cor_primaria: string | null;
  cor_secundaria: string | null;
}

const TIPO_DA_EXTENSAO: Record<string, string> = {
  png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg', ico: 'image/x-icon',
};

/** Largura e altura lidas do cabeçalho do arquivo, ou null. */
export function tamanhoDaImagem(b: Uint8Array): { largura: number; altura: number } | null {
  const at = (i: number): number => b[i] ?? 0;
  const u32be = (i: number) => ((at(i) << 24) | (at(i + 1) << 16) | (at(i + 2) << 8) | at(i + 3)) >>> 0;
  const ok = (l: number, a: number) => (l > 0 && a > 0 && l <= 8192 && a <= 8192 ? { largura: l, altura: a } : null);
  // PNG: assinatura + IHDR
  if (b.length >= 24 && at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47) {
    return ok(u32be(16), u32be(20));
  }
  // WEBP: RIFF....WEBP + VP8 / VP8L / VP8X
  if (b.length >= 30 && at(0) === 0x52 && at(1) === 0x49 && at(8) === 0x57 && at(9) === 0x45) {
    const tipo = String.fromCharCode(at(12), at(13), at(14), at(15));
    if (tipo === 'VP8X') return ok(1 + (at(24) | (at(25) << 8) | (at(26) << 16)), 1 + (at(27) | (at(28) << 8) | (at(29) << 16)));
    if (tipo === 'VP8 ') return ok((at(26) | (at(27) << 8)) & 0x3fff, (at(28) | (at(29) << 8)) & 0x3fff);
    if (tipo === 'VP8L') {
      const v = at(21) | (at(22) << 8) | (at(23) << 16) | (at(24) << 24);
      return ok((v & 0x3fff) + 1, ((v >>> 14) & 0x3fff) + 1);
    }
    return null;
  }
  // ICO: o primeiro ícone do arquivo (0 = 256)
  if (b.length >= 8 && at(0) === 0 && at(1) === 0 && at(2) === 1 && at(3) === 0) {
    return ok(at(6) || 256, at(7) || 256);
  }
  // JPEG: procura o marcador SOF
  if (b.length >= 4 && at(0) === 0xff && at(1) === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (at(i) !== 0xff) return null;
      const marcador = at(i + 1);
      const tam = (at(i + 2) << 8) | at(i + 3);
      if (marcador >= 0xc0 && marcador <= 0xcf && marcador !== 0xc4 && marcador !== 0xc8 && marcador !== 0xcc) {
        return ok((at(i + 7) << 8) | at(i + 8), (at(i + 5) << 8) | at(i + 6));
      }
      i += 2 + tam;
    }
  }
  return null;
}

/** Endereço público do ícone no balde `marcas` (só caminho seguro). */
export function urlDoIcone(supabaseUrl: string, caminho: string | null | undefined): string | null {
  if (!caminho || !/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,120}$/.test(caminho)) return null;
  return `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/marcas/${caminho}`;
}

/** O manifesto de uma marca de Revenda. */
export function manifestoDaMarca(
  marca: MarcaDoManifesto,
  icone: { url: string; tamanho: { largura: number; altura: number } | null } | null,
): Record<string, unknown> {
  const nome = marca.nome.trim().slice(0, 60) || 'App';
  const cores = marca.cor_primaria && marca.cor_secundaria ? calcularCoresDaMarca(marca.cor_primaria, marca.cor_secundaria) : null;
  const ext = icone ? (icone.url.split('.').pop() ?? '').toLowerCase() : '';
  const icones = icone
    ? [{
        src: icone.url,
        ...(icone.tamanho ? { sizes: `${icone.tamanho.largura}x${icone.tamanho.altura}` } : {}),
        ...(TIPO_DA_EXTENSAO[ext] ? { type: TIPO_DA_EXTENSAO[ext] } : {}),
        purpose: 'any',
      }]
    : [];
  return {
    id: '/',
    name: nome,
    short_name: nome.slice(0, 12).trim(),
    display: 'standalone',
    orientation: 'portrait',
    scope: '/',
    start_url: '/',
    ...(cores ? { theme_color: cores.corDoTema } : {}),
    background_color: '#ffffff',
    icons: icones,
  };
}

export interface RespostaDoManifesto {
  status: number;
  corpo: string;
  cabecalhos: Record<string, string>;
}

export interface DependenciasDoManifesto {
  supabaseUrl: string;
  /** `marca_do_dominio`: a linha, null (domínio sem marca) ou lança (banco fora). */
  buscarMarca(dominio: string): Promise<MarcaDoManifesto | null>;
  /** Os primeiros bytes do ícone, ou null. */
  baixarIcone(url: string): Promise<Uint8Array | null>;
}

const TIPO = 'application/manifest+json; charset=utf-8';

/** A resposta de /api/manifesto para o domínio pedido. */
export async function responderManifesto(host: string | null | undefined, deps: DependenciasDoManifesto): Promise<RespostaDoManifesto> {
  const dominio = normalizarDominio(host);
  const convoflow = (): RespostaDoManifesto => ({
    status: 200,
    corpo: JSON.stringify(MANIFESTO_CONVOFLOW),
    cabecalhos: { 'Content-Type': TIPO, 'Cache-Control': 'public, max-age=3600' },
  });
  if (!dominio || dominioDoConvoFlow(dominio)) return convoflow();

  let marca: MarcaDoManifesto | null;
  try {
    marca = await deps.buscarMarca(dominio);
  } catch {
    return { status: 503, corpo: '{}', cabecalhos: { 'Content-Type': TIPO, 'Cache-Control': 'no-store', 'Retry-After': '60' } };
  }
  if (!marca || typeof marca.nome !== 'string' || !marca.nome.trim()) return convoflow();

  const url = urlDoIcone(deps.supabaseUrl, marca.icone_path);
  let icone: { url: string; tamanho: { largura: number; altura: number } | null } | null = null;
  if (url) {
    let tamanho: { largura: number; altura: number } | null = null;
    try {
      const bytes = await deps.baixarIcone(url);
      tamanho = bytes ? tamanhoDaImagem(bytes) : null;
    } catch {
      tamanho = null;
    }
    icone = { url, tamanho };
  }
  return {
    status: 200,
    corpo: JSON.stringify(manifestoDaMarca(marca, icone)),
    // Curto no navegador (a Revenda troca o ícone e quer ver logo); a borda
    // do Vercel guarda um pouco mais e separa por domínio (Host).
    cabecalhos: { 'Content-Type': TIPO, 'Cache-Control': 'public, max-age=300, s-maxage=600', Vary: 'Host' },
  };
}
