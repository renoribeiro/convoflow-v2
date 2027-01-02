// =============================================================================
// dominio-da-marca: domínios das marcas de Revenda (fase F2, 27/11/2026).
// Aprovada pelos donos em 16/12/2026: a trava da produção saiu em 18/12/2026
// (docs/RUNBOOK_revenda_producao.md).
//
// POST { acao: 'adicionar', marca_id, dominio }  superadmin ou a própria Revenda (F6)
// POST { acao: 'conferir', dominio }             idem ("Conferir" da tela)
// POST { acao: 'remover', dominio }              idem (tira do Vercel também)
// POST { acao: 'estado' }                        idem: o servidor já tem a chave do Vercel?
//                                                (o painel mostra "pendente" sem tentar)
//
// A Revenda (login ATIVO, public.revenda_quem_chama perguntado com o token
// dela) só mexe em domínio da marca DELA: a marca do pedido, ou a dona do
// domínio, tem de ser da Revenda dela.
// POST { acao: 'conferir_pendentes' }            cron (public.revenda_dominios_kick,
//                                                com o segredo do cron)
//
// Segredos: VERCEL_TOKEN, VERCEL_PROJECT_ID, VERCEL_TEAM_ID (o projeto de
// teste do Vercel). Sem eles, nada é incluído e a tela diz por quê.
//
// As regras moram em _shared/dominios-marca.ts (testadas no Vitest, em
// src/lib/marca/dominiosDaMarca.test.ts). Aqui fica só o banco de verdade e o
// login. O banco confere de novo: domínio do ConvoFlow recusado pela tabela,
// um domínio por marca pela chave, o navegador só lê marca_dominios.
// =============================================================================

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.121.0';
import { corsDaOrigem } from '../_shared/validation.ts';
import { rejectUnlessBackendCaller } from '../_shared/backend-caller.ts';
import { createLogger } from '../_shared/logger.ts';
import { MSG_SEGUNDO_PASSO, SEGUNDO_PASSO_CODE, superadminSemSegundoPasso } from '../_shared/segundo-passo.ts';
import { MSG_REVENDA_DESLIGADA, REVENDA_DESLIGADA_CODE, revendaLigada } from '../_shared/revenda-ligada.ts';
import {
  ErroDoVercel,
  RecusaDoDominio,
  adicionarDominio,
  conferirLinha,
  criarClienteVercel,
  criarConsultaDns,
  dominioDoPedido,
  lerLinhaOuRecusa,
  removerDominio,
  sondarCertificado,
  type BancoDosDominios,
  type ClienteVercel,
  type DependenciasDaConferencia,
  type LinhaDoDominio,
} from '../_shared/dominios-marca.ts';

const logger = createLogger();
const COLUNAS =
  'dominio, marca_id, situacao, motivo, registros, no_vercel, no_login, dns_ok_em, pronto_em, conferido_em, criado_em';
const SEM_CHAVE =
  'O servidor ainda não tem a chave do Vercel. Nenhum domínio pode ser incluído até o responsável técnico configurar.';

function bancoDeVerdade(admin: SupabaseClient): BancoDosDominios {
  return {
    async marcaExiste(marcaId) {
      const { data, error } = await admin.from('marcas').select('id').eq('id', marcaId).maybeSingle();
      if (error) throw error;
      return !!data;
    },
    async reservar(dominio, marcaId) {
      const { error } = await admin.from('marca_dominios').insert({ dominio, marca_id: marcaId });
      if (!error) return 'ok';
      if (error.code === '23505') return 'repetido';
      if (error.code === '23514') return 'recusado';
      throw error;
    },
    async ler(dominio) {
      const { data, error } = await admin
        .from('marca_dominios')
        .select('dominio, marca_id, situacao, dns_ok_em')
        .eq('dominio', dominio)
        .maybeSingle();
      if (error) throw error;
      return (data as LinhaDoDominio | null) ?? null;
    },
    async marcarNoVercel(dominio) {
      const { error } = await admin.from('marca_dominios').update({ no_vercel: true }).eq('dominio', dominio);
      if (error) throw error;
    },
    async apagar(dominio) {
      const { error } = await admin.from('marca_dominios').delete().eq('dominio', dominio);
      if (error) throw error;
    },
    async gravar(dominio, r, anterior) {
      const agora = new Date().toISOString();
      const mudanca: Record<string, unknown> = {
        situacao: r.situacao,
        motivo: r.motivo,
        registros: r.registros,
        no_vercel: r.noVercel,
        dns_ok_em: r.dnsOkEm ? r.dnsOkEm.toISOString() : null,
        conferido_em: agora,
        atualizado_em: agora,
      };
      if (r.situacao === 'pronto' && anterior !== 'pronto') mudanca.pronto_em = agora;
      if (r.situacao !== 'pronto') mudanca.pronto_em = null;
      const { data, error } = await admin
        .from('marca_dominios')
        .update(mudanca)
        .eq('dominio', dominio)
        .select(COLUNAS)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  };
}

/** Quem chama: o Superadmin (qualquer marca) ou a Revenda (só a marca dela). */
type Chamador = { superadmin: true } | { superadmin: false; revendaId: string };

async function exigirSuperadminOuRevenda(admin: SupabaseClient, req: Request, url: string): Promise<Chamador> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) throw new RecusaDoDominio(401, 'sem_login', 'Entre de novo para continuar.');
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) throw new RecusaDoDominio(401, 'sem_login', 'Entre de novo para continuar.');
  const { data: perfil } = await admin
    .from('profiles')
    .select('role, status')
    .eq('user_id', data.user.id)
    .maybeSingle();
  if (perfil?.role === 'superadmin' && perfil.status === 'active') {
    if (superadminSemSegundoPasso(perfil.role, req.headers.get('Authorization'))) {
      throw new RecusaDoDominio(403, SEGUNDO_PASSO_CODE, MSG_SEGUNDO_PASSO);
    }
    return { superadmin: true };
  }

  // A mesma pergunta das regras do banco, feita como a pessoa.
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (anon && perfil?.role === 'revenda') {
    const comoPessoa = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: quem } = await comoPessoa.rpc('revenda_quem_chama');
    const linha = (Array.isArray(quem) ? quem[0] : quem) as { revenda_id?: string | null } | null;
    if (linha?.revenda_id) return { superadmin: false, revendaId: linha.revenda_id };
  }
  throw new RecusaDoDominio(403, 'so_superadmin_ou_revenda', 'Só o Superadmin e a própria Revenda ligam domínios desta marca.');
}

/** A marca é da Revenda de quem chama? (Superadmin: qualquer uma.) */
async function exigirMarcaDoChamador(admin: SupabaseClient, quem: Chamador, marcaId: unknown): Promise<void> {
  if (quem.superadmin) return;
  if (typeof marcaId !== 'string') throw new RecusaDoDominio(403, 'marca_de_outra_revenda', 'Esta marca não é da sua Revenda.');
  const { data } = await admin.from('marcas').select('revenda_id').eq('id', marcaId).maybeSingle();
  if (!data || data.revenda_id !== quem.revendaId) {
    throw new RecusaDoDominio(403, 'marca_de_outra_revenda', 'Esta marca não é da sua Revenda.');
  }
}

/** O domínio é de uma marca da Revenda de quem chama? (mesma resposta se não existe) */
async function exigirDominioDoChamador(admin: SupabaseClient, quem: Chamador, dominio: string): Promise<void> {
  if (quem.superadmin) return;
  const { data } = await admin.from('marca_dominios').select('marca_id').eq('dominio', dominio).maybeSingle();
  await exigirMarcaDoChamador(admin, quem, data?.marca_id ?? null);
}

function dependencias(vercel: ClienteVercel): DependenciasDaConferencia {
  return { vercel, consultarDns: criarConsultaDns(), sondar: (d) => sondarCertificado(d) };
}

async function conferirPendentes(admin: SupabaseClient, banco: BancoDosDominios, deps: DependenciasDaConferencia) {
  const { data, error } = await admin.rpc('dominios_para_conferir', { p_limite: 20 });
  if (error) throw error;
  const resumo: Record<string, string> = {};
  for (const l of (data ?? []) as Array<Omit<LinhaDoDominio, 'marca_id'>>) {
    try {
      const r = (await conferirLinha(banco, { ...l, marca_id: '' }, deps)) as { situacao?: string } | null;
      resumo[l.dominio] = String(r?.situacao ?? '?');
    } catch (erro) {
      resumo[l.dominio] = 'falhou';
      logger.warn('conferência automática falhou', { dominio: l.dominio, erro: String(erro) });
    }
  }
  return { conferidos: Object.keys(resumo).length, resumo };
}

Deno.serve(async (req: Request) => {
  const cors = await corsDaOrigem(req.headers.get('origin'));
  const json = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: { code: 'metodo', message: 'Use POST.' } }, 405);

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const chave = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !chave) return json({ error: { code: 'ambiente', message: 'Servidor sem configuração.' } }, 500);
  const admin = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });

  let corpo: Record<string, unknown>;
  try {
    corpo = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: { code: 'pedido', message: 'Pedido inválido.' } }, 400);
  }
  const acao = corpo?.acao;

  try {
    let quem: Chamador = { superadmin: true };
    if (acao === 'conferir_pendentes') {
      const recusado = await rejectUnlessBackendCaller(req, admin, (n) => Deno.env.get(n), logger, cors);
      if (recusado) return recusado;
    } else {
      quem = await exigirSuperadminOuRevenda(admin, req, url);
    }

    if (!(await revendaLigada(admin))) {
      if (acao === 'conferir_pendentes') return json({ desligada: true });
      throw new RecusaDoDominio(403, REVENDA_DESLIGADA_CODE, MSG_REVENDA_DESLIGADA);
    }

    const token = Deno.env.get('VERCEL_TOKEN') ?? '';
    const projeto = Deno.env.get('VERCEL_PROJECT_ID') ?? '';
    const time = Deno.env.get('VERCEL_TEAM_ID') ?? '';
    // Só a resposta "tem ou não tem a chave": nada do valor sai daqui.
    if (acao === 'estado') return json({ vercel_pronto: !!(token && projeto && time) });

    // A Revenda só mexe na marca dela. Conferido antes da chave do Vercel, para
    // a recusa ser a certa mesmo enquanto a chave não existe.
    if (acao === 'adicionar') await exigirMarcaDoChamador(admin, quem, corpo.marca_id);
    if (acao === 'conferir' || acao === 'remover') {
      await exigirDominioDoChamador(admin, quem, dominioDoPedido(corpo.dominio));
    }
    if (!token || !projeto || !time) throw new RecusaDoDominio(503, 'sem_chave_do_vercel', SEM_CHAVE);

    const vercel = criarClienteVercel({ token, projeto, time });
    const deps = dependencias(vercel);
    const banco = bancoDeVerdade(admin);

    switch (acao) {
      case 'adicionar':
        return json({ dominio: await adicionarDominio(banco, deps, corpo.marca_id, corpo.dominio) });
      case 'conferir': {
        const linha = await lerLinhaOuRecusa(banco, dominioDoPedido(corpo.dominio));
        return json({ dominio: await conferirLinha(banco, linha, deps) });
      }
      case 'remover':
        return json(await removerDominio(banco, vercel, corpo.dominio));
      case 'conferir_pendentes':
        return json(await conferirPendentes(admin, banco, deps));
      default:
        throw new RecusaDoDominio(400, 'acao', 'Ação desconhecida.');
    }
  } catch (erro) {
    if (erro instanceof RecusaDoDominio) {
      return json({ error: { code: erro.codigo, message: erro.message } }, erro.status);
    }
    if (erro instanceof ErroDoVercel) {
      logger.warn('Vercel recusou', { status: erro.status, codigo: erro.codigo });
      const status = erro.status === 409 ? 409 : erro.status === 400 ? 400 : 502;
      return json({ error: { code: 'vercel', message: erro.message } }, status);
    }
    logger.error('dominio-da-marca falhou', { erro: String(erro) });
    return json({ error: { code: 'interno', message: 'Não deu certo agora. Tente de novo em alguns minutos.' } }, 500);
  }
});
