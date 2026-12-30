import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { corpoDaRecusa, decidirAcessoDoChamador } from '../_shared/conta-acesso.ts';
import { createLogger } from '../_shared/logger.ts';
import { buildCorsHeaders } from '../_shared/validation.ts';
import { mensagemDePassagem } from '../_shared/agentes-ia.ts';
import { criarGateway } from '../_shared/ia/provedores/gateway.ts';
import { juntarConhecimento, type ItemDoConhecimento } from '../_shared/ia/conhecimento.ts';
import { quandoAEquipeVolta, type HorarioDaLoja } from '../_shared/ia/horario.ts';
import { buscarNoQueSabe } from '../_shared/ia/busca.ts';
import { ligarBusca } from '../_shared/ia/busca-no-banco.ts';
import { lerConversa, testarAgente } from '../_shared/ia/testar.ts';
import { avisarSeForFalhaDaChave } from '../_shared/ia/avisar-falha.ts';

/**
 * O chat do passo "Testar e ligar" (Agentes de IA): o Gerente ou o Gestor
 * conversa com o agente antes de ligar. Usa o mesmo motor da conversa de
 * verdade e NÃO toca em cliente, conversa nem WhatsApp. O gasto entra no
 * limite da Loja, com o tipo "teste".
 *
 * JSON: { agente_id, conversa: [{ de: 'cliente' | 'agente', texto }] }.
 * Quem pode: Gerente e Gestor da Loja liberada, e o superadmin (a mesma regra
 * do banco, perguntada como a própria pessoa). Agente de outra Loja e agente
 * que não existe: a mesma resposta (404).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FRASES: Readonly<Record<string, string>> = {
  ia_nao_configurada: 'A IA ainda não está configurada no ConvoFlow.',
  complemento_desligado: 'A sua Conta ainda não tem o complemento Agentes de IA.',
  loja_nao_liberada: 'Os Agentes de IA ainda não foram liberados nesta Loja.',
  sem_teto: 'Falta definir o limite de gasto por mês desta Loja.',
  teto_atingido: 'A Loja já chegou no limite de gasto deste mês.',
  sem_conhecimento: 'O agente ainda não sabe nada. Ensine algo no passo "O que ele sabe".',
};
const TENTE_DE_NOVO = 'Não foi possível testar agora. Tente de novo em instantes.';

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
  // Gasta dinheiro em nome da Conta: Conta sem acesso não testa.
  const acesso = await decidirAcessoDoChamador(admin, chamador, req.headers.get('Authorization'));
  if (!acesso.ok) return responder(corpoDaRecusa(acesso), acesso.status);

  let body: { agente_id?: unknown; conversa?: unknown };
  try {
    body = await req.json();
  } catch {
    return responder({ ok: false, error: 'Invalid JSON body' }, 400);
  }
  const agenteId = String(body?.agente_id ?? '').trim();
  const conversa = lerConversa(body?.conversa);
  if (!UUID.test(agenteId) || !conversa) return responder({ ok: false, error: 'Escreva uma mensagem para testar.' }, 400);

  // Como a própria pessoa: quem decide o que ela enxerga e muda é o banco.
  const comoPessoa = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });
  const { data: agente } = await comoPessoa
    .from('agentes_ia')
    .select('id, tenant_id, nome, funcao, tom, site, passagem')
    .eq('id', agenteId)
    .maybeSingle();
  if (!agente) return responder({ ok: false, error: 'Agente não encontrado. Feche o painel e abra de novo.' }, 404);
  const { data: pode } = await comoPessoa.rpc('agentes_ia_alcance', { p_tenant: agente.tenant_id, p_escrita: true });
  if (pode !== true) return responder({ ok: false, error: 'Só o Gerente e o Gestor da Loja testam o agente.' }, 403);

  const provedor = criarGateway(Deno.env.get('AI_GATEWAY_API_KEY'));
  const { data: lidos, error: erroBloqueios } = await admin.rpc('agente_ia_bloqueios', { p_agente: agente.id });
  if (erroBloqueios) return responder({ ok: false, error: TENTE_DE_NOVO }, 500);
  // Para testar não precisa de número escolhido.
  const bloqueios = ((lidos ?? []) as string[]).filter((b) => b !== 'sem_numero');
  const impede = provedor ? bloqueios[0] : 'ia_nao_configurada';
  if (impede) return responder({ ok: false, code: impede, error: FRASES[impede] ?? 'Este agente ainda não pode ser testado.' }, 422);

  const [{ data: loja }, { data: plataforma }, { data: itens, error: erroItens }, { data: estudo }] = await Promise.all([
    admin.from('tenants').select('name, settings').eq('id', agente.tenant_id).maybeSingle(),
    admin.from('agentes_ia_plataforma').select('modelo_conversa').maybeSingle(),
    admin.from('agentes_ia_conhecimento').select('tipo, titulo, conteudo').eq('agente_id', agente.id).order('created_at').order('id'),
    admin.from('agentes_ia_estudos').select('resultado').eq('agente_id', agente.id).eq('estado', 'aprovado').maybeSingle(),
  ]);
  if (!loja || !plataforma || erroItens) return responder({ ok: false, error: TENTE_DE_NOVO }, 500);

  const horario = (loja.settings as { business_hours?: HorarioDaLoja } | null)?.business_hours ?? null;
  const passagem = (agente.passagem ?? null) as { palavras?: unknown; depoisDeMensagens?: unknown; mensagem?: unknown } | null;
  const aoPassar = mensagemDePassagem(passagem?.mensagem, quandoAEquipeVolta(horario, new Date()));

  // Acima de 30 páginas, só os trechos parecidos com a pergunta (como na conversa).
  let conhecimento = juntarConhecimento((itens ?? []) as ItemDoConhecimento[]);
  try {
    const rpc = async <T>(nome: string, args: Record<string, unknown>): Promise<T> => {
      const { data, error } = await admin.rpc(nome, args);
      if (error) throw new Error(`${nome}: ${error.message}`);
      return data as T;
    };
    if (await rpc<boolean>('agente_ia_usa_busca', { p_agente: agente.id })) {
      conhecimento = await buscarNoQueSabe(conversa, ligarBusca(rpc, { loja: agente.tenant_id, agente: agente.id, conversa: null, provedor }));
    }
  } catch (e) {
    logger.error('agente-ia-teste: a busca falhou', { agenteId, error: e instanceof Error ? e.message : String(e) });
    await avisarSeForFalhaDaChave(admin, e instanceof Error ? e.message : String(e), logger);
    return responder({ ok: false, error: TENTE_DE_NOVO }, 500);
  }

  const resultado = await testarAgente(
    {
      agente: { nome: agente.nome, funcao: agente.funcao, tom: agente.tom, site: agente.site },
      nomeDaLoja: loja.name ?? '',
      conhecimento,
      jeito: estudo?.resultado,
      conversa,
      modelo: plataforma.modelo_conversa,
      bloqueios,
    },
    passagem,
    aoPassar,
    {
      provedor,
      registrarGasto: async (modelo, r) => {
        const { error } = await admin.rpc('agente_ia_registrar_gasto', {
          p_loja: agente.tenant_id,
          p_agente: agente.id,
          p_conversa: null,
          p_tipo: 'teste',
          p_modelo: r.modelo,
          p_entrada: r.tokensEntrada,
          p_saida: r.tokensSaida,
          p_usd: r.custoUsd,
          p_modelo_pedido: modelo,
          p_fonte: r.custoFonte,
        });
        if (error) throw new Error(error.message);
      },
    },
  );
  logger.info('agente-ia-teste', { agenteId, acao: resultado.acao, motivo: resultado.acao === 'passar' ? resultado.motivo : undefined });
  if (resultado.acao === 'passar' && resultado.erro) {
    await avisarSeForFalhaDaChave(admin, resultado.erro, logger);
    const { erro: _erro, ...semErro } = resultado;
    return responder({ ok: true, ...semErro }, 200);
  }
  return responder({ ok: true, ...resultado }, 200);
});
