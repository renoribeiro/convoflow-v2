import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { corpoDaRecusa, decidirAcessoDoChamador } from '../_shared/conta-acesso.ts';
import { createLogger } from '../_shared/logger.ts';
import { buildCorsHeaders } from '../_shared/validation.ts';
import { AVISO_AO_ATENDENTE, MINIMO_DE_CONVERSAS, MINIMO_DE_MENSAGENS, ehPeriodo, temMaterial, type PessoaDaEquipe } from '../_shared/agentes-ia.ts';
import { criarGateway } from '../_shared/ia/provedores/gateway.ts';
import { juntarConhecimento, type ItemDoConhecimento } from '../_shared/ia/conhecimento.ts';
import { estudar, type Material } from '../_shared/ia/estudo.ts';
import { avisarSeForFalhaDaChave } from '../_shared/ia/avisar-falha.ts';

/**
 * O passo "Aprender com a equipe" (Agentes de IA): lê as conversas de quem o
 * Gestor escolheu, SÓ da Loja do agente, tira os dados pessoais e os valores,
 * e a IA de apoio escreve um guia de jeito e as perguntas mais comuns.
 *
 * JSON: { agente_id, atendente_id, meses: 1 | 2 | 3 | 6, avisei: true }.
 * Devolve o RASCUNHO, que não é gravado em lugar nenhum: o Gestor revisa e
 * aprova pela função do banco agente_ia_aprovar_estudo. Fica gravado só que o
 * estudo aconteceu (agentes_ia_estudos) e quem confirmou o aviso ao atendente.
 *
 * Quem pode: Gerente e Gestor da Loja liberada, e o superadmin, pela regra do
 * banco perguntada como a própria pessoa. O que é de outra Loja e o que não
 * existe têm a mesma resposta (404). Nenhuma conversa vai para o log.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FRASES: Readonly<Record<string, string>> = {
  ia_nao_configurada: 'A IA ainda não está configurada no ConvoFlow.',
  complemento_desligado: 'A sua Conta ainda não tem o complemento Agentes de IA.',
  loja_nao_liberada: 'Os Agentes de IA ainda não foram liberados nesta Loja.',
  sem_teto: 'Falta definir o limite de gasto por mês desta Loja.',
  teto_atingido: 'A Loja já chegou no limite de gasto deste mês.',
};
const TENTE_DE_NOVO = 'Não foi possível estudar as conversas agora. Tente de novo em instantes.';
const POUCO = `Ainda há pouca conversa desta pessoa neste período. São precisas pelo menos ${MINIMO_DE_CONVERSAS} conversas e ${MINIMO_DE_MENSAGENS} mensagens com perguntas e respostas.`;

Deno.serve(async (req: Request) => {
  const logger = createLogger(req);
  const corsHeaders = buildCorsHeaders(req.headers.get('origin'));
  const responder = (body: Record<string, unknown>, status: number) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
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
  // Gasta dinheiro em nome da Conta: Conta sem acesso não estuda.
  const acesso = await decidirAcessoDoChamador(admin, chamador, req.headers.get('Authorization'));
  if (!acesso.ok) return responder(corpoDaRecusa(acesso), acesso.status);

  let body: { agente_id?: unknown; atendente_id?: unknown; meses?: unknown; avisei?: unknown };
  try {
    body = await req.json();
  } catch {
    return responder({ ok: false, error: 'Invalid JSON body' }, 400);
  }
  const agenteId = String(body?.agente_id ?? '').trim();
  const atendenteId = String(body?.atendente_id ?? '').trim();
  const meses = body?.meses;
  if (!UUID.test(agenteId) || !UUID.test(atendenteId) || !ehPeriodo(meses)) {
    return responder({ ok: false, error: 'Escolha a pessoa e o período.' }, 400);
  }
  if (body?.avisei !== true) return responder({ ok: false, code: 'sem_aviso', error: `Marque a caixa: "${AVISO_AO_ATENDENTE}".` }, 422);

  // Como a própria pessoa: quem decide o que ela enxerga e muda é o banco.
  const comoPessoa = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: agente } = await comoPessoa.from('agentes_ia').select('id, tenant_id, site').eq('id', agenteId).maybeSingle();
  if (!agente) return responder({ ok: false, error: 'Agente não encontrado. Feche o painel e abra de novo.' }, 404);
  const { data: pode } = await comoPessoa.rpc('agentes_ia_alcance', { p_tenant: agente.tenant_id, p_escrita: true });
  if (pode !== true) return responder({ ok: false, error: 'Só o Gerente e o Gestor da Loja ensinam o agente.' }, 403);

  // A pessoa escolhida tem de ser da equipe DESTA Loja: a lista é a do banco.
  const { data: equipe, error: erroEquipe } = await comoPessoa.rpc('agente_ia_equipe', { p_agente: agente.id, p_meses: meses });
  if (erroEquipe) return responder({ ok: false, error: TENTE_DE_NOVO }, 500);
  const pessoa = ((equipe ?? []) as PessoaDaEquipe[]).find((p) => p.id === atendenteId);
  if (!pessoa) return responder({ ok: false, error: 'Esta pessoa não atende nesta Loja. Escolha outra.' }, 404);
  if (!temMaterial({ conversas: Number(pessoa.conversas), mensagens: Number(pessoa.mensagens) })) {
    return responder({ ok: false, code: 'pouco_material', error: POUCO }, 422);
  }

  const provedor = criarGateway(Deno.env.get('AI_GATEWAY_API_KEY'));
  const { data: lidos, error: erroBloqueios } = await admin.rpc('agente_ia_bloqueios', { p_agente: agente.id });
  if (erroBloqueios) return responder({ ok: false, error: TENTE_DE_NOVO }, 500);
  // Para aprender o jeito não precisa de número nem de conhecimento.
  const bloqueios = ((lidos ?? []) as string[]).filter((b) => b !== 'sem_numero' && b !== 'sem_conhecimento');
  const impede = provedor ? bloqueios[0] : 'ia_nao_configurada';
  if (impede) return responder({ ok: false, code: impede, error: FRASES[impede] ?? 'Este agente ainda não pode aprender.' }, 422);

  // O registro do aviso vem antes de qualquer leitura de conversa.
  const { data: estudo, error: erroEstudo } = await admin
    .from('agentes_ia_estudos')
    .insert({
      tenant_id: agente.tenant_id,
      agente_id: agente.id,
      atendente_id: atendenteId,
      meses,
      conversas: Number(pessoa.conversas),
      mensagens: Number(pessoa.mensagens),
      avisado_por: user.id,
    })
    .select('id')
    .single();
  if (erroEstudo || !estudo) return responder({ ok: false, error: TENTE_DE_NOVO }, 500);
  const marcar = async (estado: 'estudado' | 'falhou') => {
    const { error } = await admin.from('agentes_ia_estudos').update({ estado }).eq('id', estudo.id).eq('estado', 'estudando');
    return !error;
  };

  const [{ data: material, error: erroMaterial }, { data: plataforma }, { data: itens, error: erroItens }] = await Promise.all([
    admin.rpc('agente_ia_material', { p_agente: agente.id, p_atendente: atendenteId, p_meses: meses }),
    admin.from('agentes_ia_plataforma').select('modelo_apoio').maybeSingle(),
    admin.from('agentes_ia_conhecimento').select('tipo, titulo, conteudo').eq('agente_id', agente.id).order('created_at').order('id'),
  ]);
  if (erroMaterial || !material || !plataforma || erroItens) {
    await marcar('falhou');
    return responder({ ok: false, error: TENTE_DE_NOVO }, 500);
  }

  const r = await estudar(
    {
      material: material as Material,
      modelo: plataforma.modelo_apoio,
      bloqueios,
      conhecimento: juntarConhecimento((itens ?? []) as ItemDoConhecimento[]),
      site: agente.site,
    },
    {
      provedor,
      registrarGasto: async (modelo, x) => {
        const { error } = await admin.rpc('agente_ia_registrar_gasto', {
          p_loja: agente.tenant_id,
          p_agente: agente.id,
          p_conversa: null,
          p_tipo: 'estudo',
          p_modelo: x.modelo,
          p_entrada: x.tokensEntrada,
          p_saida: x.tokensSaida,
          p_usd: x.custoUsd,
          p_modelo_pedido: modelo,
          p_fonte: x.custoFonte,
        });
        if (error) throw new Error(error.message);
      },
    },
  );
  logger.info('agente-ia-estudo', { agenteId, estudo: estudo.id, ok: r.ok, motivo: r.ok ? undefined : r.motivo, detalhe: r.ok ? undefined : r.detalhe });
  if (!r.ok) {
    await marcar('falhou');
    await avisarSeForFalhaDaChave(admin, r.detalhe, logger);
    const error = r.motivo === 'pouco_material' ? POUCO : (FRASES[r.motivo] ?? TENTE_DE_NOVO);
    return responder({ ok: false, code: r.motivo, error }, 422);
  }
  if (!(await marcar('estudado'))) return responder({ ok: false, error: TENTE_DE_NOVO }, 500);
  return responder({ ok: true, estudo_id: estudo.id, resultado: r.resultado, de_fora: r.deFora }, 200);
});
