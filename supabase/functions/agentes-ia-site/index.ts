import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { corpoDaRecusa, decidirAcessoDoChamador } from '../_shared/conta-acesso.ts';
import { createLogger } from '../_shared/logger.ts';
import { buildCorsHeaders } from '../_shared/validation.ts';
import { dominioDe, LIMITE_DE_LETRAS } from '../_shared/agentes-ia.ts';
import { dominioValido, FRASES, lerOSite, type ResultadoDaLeitura } from '../_shared/ia/site.ts';

/**
 * Agentes de IA (fase 4): o agente lê o site da Loja. Só quando alguém aperta o
 * botão: nada aqui roda sozinho.
 *
 * JSON, sempre de quem está logado:
 *   - { acao: 'ler', agente_id, endereco }: responde 202 e lê depois. Só o
 *     domínio escrito, até 50 páginas (_shared/ia/site.ts). A tela acompanha
 *     por public.agentes_ia_sites. No fim, as páginas novas trocam as antigas
 *     de uma vez; se a leitura falhar, as antigas ficam.
 *   - { acao: 'apagar', agente_id }: apaga o que foi lido do site.
 *
 * Quem pode: Gerente e Gestor da Loja liberada, e o superadmin (a mesma regra
 * do banco, perguntada como a própria pessoa). Agente de outra Loja e agente
 * que não existe: a mesma resposta (404). Nada aqui chama IA.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TENTE_DE_NOVO = 'Não foi possível ler o site agora. Tente de novo em instantes.';

Deno.serve(async (req: Request) => {
  const logger = createLogger(req);
  const cors = buildCorsHeaders(req.headers.get('origin'));
  const responder = (corpo: unknown, status: number) =>
    new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return responder({ ok: false, error: 'Method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !service) return responder({ ok: false, error: 'Server misconfigured' }, 500);
  const admin = createClient(url, service, { auth: { persistSession: false } });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return responder({ ok: false, error: 'Missing authorization header' }, 401);
  const { data: { user }, error: erroLogin } = await admin.auth.getUser(token);
  if (erroLogin || !user) return responder({ ok: false, error: 'Invalid token' }, 401);

  const { data: chamador } = await admin.from('profiles').select('tenant_id, role, status').eq('user_id', user.id).maybeSingle();
  // Grava em nome da Conta: Conta sem acesso não muda nada.
  const acesso = await decidirAcessoDoChamador(admin, chamador, req.headers.get('Authorization'));
  if (!acesso.ok) return responder(corpoDaRecusa(acesso), acesso.status);

  let body: { acao?: unknown; agente_id?: unknown; endereco?: unknown };
  try {
    body = await req.json();
  } catch {
    return responder({ ok: false, error: 'Invalid JSON body' }, 400);
  }
  const agenteId = String(body?.agente_id ?? '').trim();
  if (!UUID.test(agenteId) || (body?.acao !== 'ler' && body?.acao !== 'apagar')) return responder({ ok: false, error: 'Pedido desconhecido.' }, 400);

  // Como a própria pessoa: quem decide o que ela enxerga e muda é o banco.
  const comoPessoa = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: agente } = await comoPessoa.from('agentes_ia').select('id, tenant_id').eq('id', agenteId).maybeSingle();
  if (!agente) return responder({ ok: false, error: 'Agente não encontrado. Feche o painel e abra de novo.' }, 404);
  const { data: pode } = await comoPessoa.rpc('agentes_ia_alcance', { p_tenant: agente.tenant_id, p_escrita: true });
  if (pode !== true) return responder({ ok: false, error: 'Só o Gerente e o Gestor da Loja mudam o que o agente sabe.' }, 403);

  if (body.acao === 'apagar') {
    // A leitura que estiver no meio perde a linha dela e não grava mais nada.
    const { error: erroSite } = await admin.from('agentes_ia_sites').delete().eq('agente_id', agente.id);
    const { error } = await admin.from('agentes_ia_conhecimento').delete().eq('agente_id', agente.id).eq('tipo', 'site');
    if (error || erroSite) return responder({ ok: false, error: 'Não foi possível apagar agora. Tente de novo em instantes.' }, 500);
    logger.info('agentes-ia-site: apagado', { agenteId });
    return responder({ ok: true }, 200);
  }

  const dominio = dominioDe(String(body.endereco ?? '').trim());
  if (!dominioValido(dominio)) return responder({ ok: false, error: FRASES.invalido }, 422);

  const { data: itens, error: erroItens } = await admin
    .from('agentes_ia_conhecimento')
    .select('caracteres')
    .eq('agente_id', agente.id)
    .neq('tipo', 'site');
  if (erroItens) return responder({ ok: false, error: TENTE_DE_NOVO }, 500);
  // As páginas antigas do site saem: o espaço delas volta.
  const maximoDeLetras = LIMITE_DE_LETRAS - (itens ?? []).reduce((s: number, i: { caracteres: number | null }) => s + (i.caracteres ?? 0), 0);

  const { data: leitura, error: erroComeco } = await admin.rpc('agente_ia_site_comecar', {
    p_agente: agente.id,
    p_endereco: dominio,
    p_pessoa: user.id,
  });
  if (erroComeco) {
    const pronta = (erroComeco as { code?: string }).code === 'CF422';
    return responder({ ok: false, error: pronta ? erroComeco.message : TENTE_DE_NOVO }, pronta ? 422 : 500);
  }
  const { inicio, limite } = leitura as { inicio: string; limite: number };

  const gravar = async (r: ResultadoDaLeitura): Promise<void> => {
    const { data, error } = await admin.rpc('agente_ia_site_gravar', {
      p_agente: agente.id,
      p_inicio: inicio,
      p_paginas: r.ok ? r.paginas : [],
      p_aviso: r.ok ? r.aviso : r.motivo,
    });
    if (!error) {
      logger.info('agentes-ia-site: leitura terminou', { agenteId, paginas: data, leu: r.ok });
      return;
    }
    logger.error('agentes-ia-site: não gravou', { agenteId, code: (error as { code?: string }).code });
    if (r.ok) await gravar({ ok: false, motivo: (error as { code?: string }).code === 'CF422' ? error.message : TENTE_DE_NOVO });
  };

  const trabalho = lerOSite(
    { dominio, maximoDePaginas: limite, maximoDeLetras },
    {
      aoLer: async (paginas) => {
        await admin
          .from('agentes_ia_sites')
          .update({ paginas_lidas: paginas, updated_at: new Date().toISOString() })
          .eq('agente_id', agente.id)
          .eq('iniciado_em', inicio)
          .eq('estado', 'lendo');
      },
    },
  )
    .then(gravar)
    .catch(async (e) => {
      logger.error('agentes-ia-site: falhou', { agenteId, error: e instanceof Error ? e.message : String(e) });
      await gravar({ ok: false, motivo: TENTE_DE_NOVO });
    });

  // deno-lint-ignore no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(trabalho);
  else await trabalho;
  return responder({ ok: true, limite }, 202);
});
