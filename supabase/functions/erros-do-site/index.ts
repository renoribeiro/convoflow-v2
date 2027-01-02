// =============================================================================
// erros-do-site — guarda os erros que o navegador registrou (checkup 2026-12,
// S11 passo 2; decisão do dono de 29/12).
// =============================================================================
// Quem chama é o logger do site (src/lib/logger.ts, envio entregue pelo
// src/integrations/supabase/client.ts), com ou sem login: a tela de entrar,
// o cadastro e o definir senha também quebram. Por isso verify_jwt = false.
//
// - Só POST, só da origem do site, a das marcas incluída (corsDaOrigem); outra origem: 403.
// - Corpo até 16 KB e até 10 registros; só error e warn; lista fechada de
//   campos; caminho limpo e texto livre sem dado pessoal (_shared/erros-do-site.ts).
// - A pessoa e a Conta vêm da sessão (auth.getUser), nunca do corpo. Sem
//   sessão válida, o registro fica sem pessoa.
// - Limites e gravação no banco, numa transação: erros_do_site_registrar
//   (60/h por pessoa, 20/h por origem sem login, 2.000/h no total).
// - Chave ERROS_DO_SITE_LIGADO: fora de "true", responde 204 sem gravar.
// - Responde 204 sempre que a origem é a do site, gravando ou não: o site
//   nunca reenvia.
// - Fica fora da trava da Conta sem acesso (travaNoServidor.test.ts, LIVRES):
//   não escreve dado do cliente nem gasta, e Conta bloqueada também tem erro.
// - ?csp=1 (S05, checkup 2026-12): relatórios da política de scripts em modo
//   relatório, que o navegador manda para /api/csp (vercel.json). Sem login,
//   sem pessoa; só diretiva, origem bloqueada e caminho limpo
//   (normalizarRelatorioCsp); cota própria no banco (20270103000001).
// =============================================================================

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.121.0';
import { corsDaOrigem } from '../_shared/validation.ts';
import {
  TAMANHO_MAXIMO_DO_CORPO,
  errosDoSiteLigado,
  hashDaOrigem,
  ipDoPedido,
  navegadorDoUA,
  normalizarLote,
  normalizarRelatorioCsp,
  origemPermitida,
  pareceJwtDeSessao,
} from '../_shared/erros-do-site.ts';

Deno.serve(async (req: Request) => {
  const origem = req.headers.get('origin');
  const cors = await corsDaOrigem(origem);
  const permitida = origemPermitida(origem, cors['Access-Control-Allow-Origin'] ?? '');

  if (new URL(req.url).searchParams.get('csp') === '1') {
    return await relatorioCsp(req, origem, permitida, cors);
  }

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: permitida ? 204 : 403, headers: cors });
  }
  if (!permitida) return new Response(null, { status: 403, headers: cors });
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: cors });

  const pronto = new Response(null, { status: 204, headers: cors });

  if (!errosDoSiteLigado(Deno.env.get('ERROS_DO_SITE_LIGADO'))) return pronto;

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return pronto;

  try {
    const declarado = Number(req.headers.get('content-length') ?? '0');
    if (declarado > TAMANHO_MAXIMO_DO_CORPO) return pronto;
    const bruto = await req.text();
    if (new TextEncoder().encode(bruto).length > TAMANHO_MAXIMO_DO_CORPO) return pronto;

    let corpo: unknown = null;
    try { corpo = JSON.parse(bruto); } catch { return pronto; }
    const registros = normalizarLote(corpo);
    if (registros.length === 0) return pronto;

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    let usuario: string | null = null;
    const token = pareceJwtDeSessao(req.headers.get('authorization'));
    if (token) {
      const { data } = await admin.auth.getUser(token);
      usuario = data?.user?.id ?? null;
    }

    const dia = new Date().toISOString().slice(0, 10);
    const origemHash = await hashDaOrigem(ipDoPedido(req.headers), dia, serviceKey);

    const { error } = await admin.rpc('erros_do_site_registrar', {
      p_registros: registros,
      p_usuario: usuario,
      p_origem_hash: origemHash,
      p_navegador: navegadorDoUA(req.headers.get('user-agent')),
    });
    if (error) console.error('[erros-do-site] gravação recusada:', error.code ?? 'sem código');
  } catch (e) {
    console.error('[erros-do-site] falhou:', e instanceof Error ? e.name : 'erro');
  }
  return pronto;
});

/**
 * Relatório de CSP. O navegador manda sem login, às vezes sem Origin (o
 * relatório é da própria página): aceita sem Origin ou com a do site.
 */
async function relatorioCsp(
  req: Request,
  origem: string | null,
  permitida: boolean,
  cors: Record<string, string>,
): Promise<Response> {
  if (origem && !permitida) return new Response(null, { status: 403, headers: cors });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: cors });
  const pronto = new Response(null, { status: 204, headers: cors });
  if (!errosDoSiteLigado(Deno.env.get('ERROS_DO_SITE_LIGADO'))) return pronto;

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceKey) return pronto;

  try {
    const declarado = Number(req.headers.get('content-length') ?? '0');
    if (declarado > TAMANHO_MAXIMO_DO_CORPO) return pronto;
    const bruto = await req.text();
    if (new TextEncoder().encode(bruto).length > TAMANHO_MAXIMO_DO_CORPO) return pronto;
    let corpo: unknown = null;
    try { corpo = JSON.parse(bruto); } catch { return pronto; }
    const registros = normalizarRelatorioCsp(corpo);
    if (registros.length === 0) return pronto;

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const dia = new Date().toISOString().slice(0, 10);
    const origemHash = await hashDaOrigem(ipDoPedido(req.headers), dia, serviceKey);
    const { error } = await admin.rpc('erros_do_site_registrar', {
      p_registros: registros,
      p_usuario: null,
      p_origem_hash: origemHash,
      p_navegador: navegadorDoUA(req.headers.get('user-agent')),
    });
    if (error) console.error('[erros-do-site] csp: gravação recusada:', error.code ?? 'sem código');
  } catch (e) {
    console.error('[erros-do-site] csp falhou:', e instanceof Error ? e.name : 'erro');
  }
  return pronto;
}
