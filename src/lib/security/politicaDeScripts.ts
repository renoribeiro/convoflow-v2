/**
 * A política de scripts do site (Content-Security-Policy), em MODO RELATÓRIO
 * (S05, checkup 2026-12). Ela não bloqueia nada: o navegador só conta, em
 * /api/csp, o que bloquearia. Os relatórios vão para public.erros_do_site
 * (função erros-do-site, ?csp=1), sem dado pessoal e com limite próprio.
 *
 * O cabeçalho mora no vercel.json (Content-Security-Policy-Report-Only); este
 * arquivo é a fonte legível, e src/lib/security/politicaDeScripts.test.ts
 * confere que os dois dizem a mesma coisa. Mudou aqui, mude lá.
 *
 * Endereços revistos em 30/12/2026, contra o código e o site no ar:
 *   - Supabase (API, Realtime, arquivos): o projeto, https e wss.
 *   - Meta: SDK do cadastro incorporado (connect.facebook.net), janelas e
 *     chamadas em *.facebook.com.
 *   - Cloudflare Turnstile ("não sou um robô", cadastro e login).
 *   - Rewardful (indicação, r.wdfl.co e a API dele).
 *   - CEP e cidade na tela de dados fiscais (ViaCEP, BrasilAPI, IBGE) e a busca
 *     de endereço da localização em Conversas (OpenStreetMap).
 *   - Imagens de qualquer https: fotos de perfil do WhatsApp e do Instagram
 *     mudam de servidor o tempo todo, e imagem não executa nada.
 * Para virar bloqueio de verdade (Content-Security-Policy), os relatórios de
 * algumas semanas têm de estar limpos: decisão do dono, não deste arquivo.
 */

const SUPABASE = 'https://pqjkuwyshybxldzpfbbs.supabase.co';
const SUPABASE_WS = 'wss://pqjkuwyshybxldzpfbbs.supabase.co';

export const ENDERECO_DOS_RELATORIOS = '/api/csp';

export const DIRETIVAS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['default-src', ["'self'"]],
  ['script-src', ["'self'", 'https://connect.facebook.net', 'https://challenges.cloudflare.com', 'https://r.wdfl.co']],
  ['style-src', ["'self'", "'unsafe-inline'"]],
  ['img-src', ["'self'", 'data:', 'blob:', 'https:']],
  ['font-src', ["'self'", 'data:']],
  ['media-src', ["'self'", 'blob:', 'data:', SUPABASE]],
  [
    'connect-src',
    [
      "'self'",
      SUPABASE,
      SUPABASE_WS,
      'https://*.facebook.com',
      'https://connect.facebook.net',
      'https://challenges.cloudflare.com',
      'https://r.wdfl.co',
      'https://*.getrewardful.com',
      'https://viacep.com.br',
      'https://brasilapi.com.br',
      'https://servicodados.ibge.gov.br',
      'https://nominatim.openstreetmap.org',
    ],
  ],
  ['frame-src', ["'self'", 'blob:', 'https://challenges.cloudflare.com', 'https://*.facebook.com']],
  ['worker-src', ["'self'", 'blob:']],
  ['manifest-src', ["'self'"]],
  ['object-src', ["'none'"]],
  ['base-uri', ["'self'"]],
  ['form-action', ["'self'"]],
  ['frame-ancestors', ["'self'"]],
  ['report-uri', [ENDERECO_DOS_RELATORIOS]],
];

export function montarPolitica(): string {
  return DIRETIVAS.map(([nome, valores]) => `${nome} ${valores.join(' ')}`).join('; ');
}
