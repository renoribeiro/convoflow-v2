import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { extractText, getDocumentProxy } from 'npm:unpdf@3.0.0';
import { corpoDaRecusa, decidirAcessoDoChamador } from '../_shared/conta-acesso.ts';
import { createLogger } from '../_shared/logger.ts';
import { buildCorsHeaders } from '../_shared/validation.ts';
import {
  ERRO_MUITAS_PAGINAS,
  MENSAGENS_DA_EXTRACAO,
  MIME_DO_TIPO,
  PAGINAS_MAXIMAS_DO_PDF,
  TAMANHO_MAXIMO_DO_ARQUIVO,
  cabeNoAgente,
  extrairTexto,
} from '../_shared/agentes-ia.ts';

/**
 * Agentes de IA (fase 1): os arquivos do que o agente sabe, e apagar o agente.
 *
 * Três pedidos, sempre de quem está logado:
 *   - enviar (multipart: acao=enviar, agente_id, arquivo): lê o texto do PDF,
 *     Word (.docx) ou texto (.txt) AQUI no servidor, confere o limite de 30
 *     páginas do agente, guarda o arquivo original no depósito privado
 *     agentes-ia (<tenant_id>/<agente_id>/<id>.<tipo>) e grava o texto;
 *   - remover (JSON: { acao: 'remover', conhecimento_id }): apaga a linha e o
 *     arquivo juntos;
 *   - apagar_agente (JSON: { acao: 'apagar_agente', agente_id }): apaga o
 *     agente, tudo o que ele sabe e os arquivos dele.
 *
 * Quem pode: a MESMA regra do banco (public.agentes_ia_alcance), perguntada
 * como a própria pessoa: Gerente e Gestor da Loja liberada; superadmin. O
 * Atendente lê na tela e recebe 403 aqui. A Conta sem acesso é recusada antes
 * de tudo (decidirAcessoDoChamador). Agente de outra Loja e agente que não
 * existe recebem a mesma resposta (404).
 *
 * Nada aqui chama IA. Nunca registra o conteúdo do arquivo nem o nome dele no
 * log: só ids, tipo, tamanho e o motivo da recusa.
 */

const BUCKET = 'agentes-ia';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MSG_SO_GERENTE_E_GESTOR = 'Só o Gerente e o Gestor da Loja mudam o que o agente sabe.';
const MSG_AGENTE_NAO_ENCONTRADO = 'Agente não encontrado. Feche o painel e abra de novo.';
const MSG_NAO_GUARDOU = 'Não foi possível guardar o arquivo agora. Tente de novo em instantes.';

type Json = Record<string, unknown>;
type Responder = (body: Json, status: number) => Response;

/** O leitor de PDF (só o servidor carrega a biblioteca). */
async function lerPdf(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  if (pdf.numPages > PAGINAS_MAXIMAS_DO_PDF) throw new Error(ERRO_MUITAS_PAGINAS);
  const { text } = await extractText(pdf, { mergePages: true });
  return Array.isArray(text) ? text.join('\n') : String(text ?? '');
}

/** O nome do arquivo como a tela mostra: sem pasta, sem caractere de controle, até 200 letras. */
function nomeLimpo(nome: string): string {
  const base = nome.split(/[\\/]/).pop() ?? 'arquivo';
  const limpo = [...base].filter((c) => { const k = c.charCodeAt(0); return k > 0x1f && k !== 0x7f; }).join('').trim();
  return (limpo || 'arquivo').slice(0, 200);
}

/** A pessoa pode mudar os agentes desta Loja? A mesma regra das policies. */
async function podeMudar(comoPessoa: SupabaseClient, tenantId: string): Promise<boolean> {
  const { data, error } = await comoPessoa.rpc('agentes_ia_alcance', { p_tenant: tenantId, p_escrita: true });
  return !error && data === true;
}

/** O agente, lido como a pessoa: só aparece se ela enxerga (Loja liberada e dela). */
async function agenteVisivel(comoPessoa: SupabaseClient, agenteId: string) {
  const { data } = await comoPessoa.from('agentes_ia').select('id, tenant_id').eq('id', agenteId).maybeSingle();
  return data as { id: string; tenant_id: string } | null;
}

/** Só apaga arquivo de dentro da pasta do agente. */
function caminhosDaPasta(caminhos: Array<string | null>, tenantId: string, agenteId: string): string[] {
  const pasta = `${tenantId}/${agenteId}/`;
  return caminhos.filter((c): c is string => typeof c === 'string' && c.startsWith(pasta) && !c.includes('..'));
}

async function enviar(
  req: Request,
  admin: SupabaseClient,
  comoPessoa: SupabaseClient,
  responder: Responder,
  logger: ReturnType<typeof createLogger>,
): Promise<Response> {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return responder({ ok: false, error: 'Envie o arquivo de novo.' }, 400);
  }
  const agenteId = String(form.get('agente_id') ?? '').trim();
  const arquivo = form.get('arquivo');
  if (!UUID_PATTERN.test(agenteId)) return responder({ ok: false, error: 'agente_id inválido.' }, 400);
  if (!(arquivo instanceof File)) return responder({ ok: false, error: 'Escolha um arquivo.' }, 400);
  if (arquivo.size > TAMANHO_MAXIMO_DO_ARQUIVO) {
    return responder({ ok: false, code: 'grande', error: MENSAGENS_DA_EXTRACAO.grande }, 413);
  }

  const agente = await agenteVisivel(comoPessoa, agenteId);
  if (!agente) return responder({ ok: false, error: MSG_AGENTE_NAO_ENCONTRADO }, 404);
  if (!(await podeMudar(comoPessoa, agente.tenant_id))) return responder({ ok: false, error: MSG_SO_GERENTE_E_GESTOR }, 403);

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const lido = await extrairTexto({ nome: arquivo.name, bytes }, { lerPdf });
  if (!lido.ok) {
    logger.info('agentes-ia-arquivos: arquivo recusado', { agenteId, motivo: lido.motivo, bytes: bytes.length });
    return responder({ ok: false, code: lido.motivo, error: lido.mensagem }, 422);
  }

  const { data: itens, error: erroItens } = await admin
    .from('agentes_ia_conhecimento')
    .select('caracteres')
    .eq('agente_id', agente.id);
  if (erroItens) return responder({ ok: false, error: MSG_NAO_GUARDOU }, 500);
  const usadas = (itens ?? []).reduce((s: number, i: { caracteres: number | null }) => s + (i.caracteres ?? 0), 0);
  const limite = cabeNoAgente(usadas, lido.letras);
  if (!limite.cabe) return responder({ ok: false, code: 'limite', error: limite.mensagem }, 422);

  const id = crypto.randomUUID();
  const caminho = `${agente.tenant_id}/${agente.id}/${id}.${lido.tipo}`;
  const { error: erroUpload } = await admin.storage
    .from(BUCKET)
    .upload(caminho, bytes, { contentType: MIME_DO_TIPO[lido.tipo], upsert: false });
  if (erroUpload) {
    logger.error('agentes-ia-arquivos: upload falhou', { agenteId, erro: erroUpload.message });
    return responder({ ok: false, error: MSG_NAO_GUARDOU }, 500);
  }

  const { data: item, error: erroInsert } = await admin
    .from('agentes_ia_conhecimento')
    .insert({
      id,
      agente_id: agente.id,
      tenant_id: agente.tenant_id,
      tipo: 'arquivo',
      titulo: null,
      conteudo: lido.texto,
      arquivo_nome: nomeLimpo(arquivo.name),
      arquivo_tipo: lido.tipo,
      arquivo_caminho: caminho,
      arquivo_bytes: bytes.length,
    })
    .select('id, agente_id, tenant_id, tipo, titulo, arquivo_nome, arquivo_tipo, arquivo_bytes, caracteres, created_at')
    .single();
  if (erroInsert) {
    await admin.storage.from(BUCKET).remove([caminho]);
    const code = (erroInsert as { code?: string }).code;
    logger.error('agentes-ia-arquivos: gravar falhou', { agenteId, code });
    if (code === 'CF422') return responder({ ok: false, code: 'limite', error: erroInsert.message }, 422);
    return responder({ ok: false, error: MSG_NAO_GUARDOU }, 500);
  }

  logger.info('agentes-ia-arquivos: arquivo guardado', { agenteId, id, tipo: lido.tipo, bytes: bytes.length, letras: lido.letras });
  return responder({ ok: true, item }, 200);
}

async function remover(
  conhecimentoId: string,
  admin: SupabaseClient,
  comoPessoa: SupabaseClient,
  responder: Responder,
  logger: ReturnType<typeof createLogger>,
): Promise<Response> {
  const { data: item } = await comoPessoa
    .from('agentes_ia_conhecimento')
    .select('id, agente_id, tenant_id, tipo, arquivo_caminho')
    .eq('id', conhecimentoId)
    .maybeSingle();
  if (!item) return responder({ ok: false, error: 'Este item já não existe. Feche o painel e abra de novo.' }, 404);
  if (!(await podeMudar(comoPessoa, item.tenant_id))) return responder({ ok: false, error: MSG_SO_GERENTE_E_GESTOR }, 403);

  const { error } = await admin.from('agentes_ia_conhecimento').delete().eq('id', item.id);
  if (error) return responder({ ok: false, error: 'Não foi possível apagar agora. Tente de novo em instantes.' }, 500);

  const caminhos = caminhosDaPasta([item.arquivo_caminho], item.tenant_id, item.agente_id);
  if (caminhos.length > 0) {
    const { error: erroArquivo } = await admin.storage.from(BUCKET).remove(caminhos);
    if (erroArquivo) logger.error('agentes-ia-arquivos: arquivo ficou no depósito', { id: item.id, erro: erroArquivo.message });
  }
  logger.info('agentes-ia-arquivos: item apagado', { id: item.id, tipo: item.tipo });
  return responder({ ok: true }, 200);
}

async function apagarAgente(
  agenteId: string,
  admin: SupabaseClient,
  comoPessoa: SupabaseClient,
  responder: Responder,
  logger: ReturnType<typeof createLogger>,
): Promise<Response> {
  const agente = await agenteVisivel(comoPessoa, agenteId);
  if (!agente) return responder({ ok: false, error: MSG_AGENTE_NAO_ENCONTRADO }, 404);
  if (!(await podeMudar(comoPessoa, agente.tenant_id))) {
    return responder({ ok: false, error: 'Só o Gerente e o Gestor da Loja apagam um agente.' }, 403);
  }

  const { data: arquivos } = await admin
    .from('agentes_ia_conhecimento')
    .select('arquivo_caminho')
    .eq('agente_id', agente.id)
    .eq('tipo', 'arquivo');

  const { error } = await admin.from('agentes_ia').delete().eq('id', agente.id);
  if (error) return responder({ ok: false, error: 'Não foi possível apagar o agente agora. Tente de novo em instantes.' }, 500);

  const caminhos = caminhosDaPasta(
    (arquivos ?? []).map((a: { arquivo_caminho: string | null }) => a.arquivo_caminho),
    agente.tenant_id,
    agente.id,
  );
  if (caminhos.length > 0) {
    const { error: erroArquivos } = await admin.storage.from(BUCKET).remove(caminhos);
    if (erroArquivos) logger.error('agentes-ia-arquivos: arquivos ficaram no depósito', { agenteId, erro: erroArquivos.message });
  }
  logger.info('agentes-ia-arquivos: agente apagado', { agenteId, arquivos: caminhos.length });
  return responder({ ok: true, arquivos_removidos: caminhos.length }, 200);
}

Deno.serve(async (req: Request) => {
  const logger = createLogger(req);
  const corsHeaders = buildCorsHeaders(req.headers.get('origin'));
  const responder: Responder = (body, status) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return responder({ ok: false, error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) {
    logger.error('Missing Supabase configuration');
    return responder({ ok: false, error: 'Server misconfigured' }, 500);
  }
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return responder({ ok: false, error: 'Missing authorization header' }, 401);
  const token = authHeader.replace(/^Bearer\s+/i, '');
  const { data: { user }, error: authError } = await admin.auth.getUser(token);
  if (authError || !user) return responder({ ok: false, error: 'Invalid token' }, 401);

  const { data: chamador } = await admin
    .from('profiles')
    .select('tenant_id, role, status')
    .eq('user_id', user.id)
    .maybeSingle();

  // Grava e apaga em nome da Conta: Conta sem acesso não muda nada.
  const acesso = await decidirAcessoDoChamador(admin, chamador, req.headers.get('Authorization'));
  if (!acesso.ok) return responder(corpoDaRecusa(acesso), acesso.status);

  // Como a própria pessoa: quem decide o que ela enxerga e muda é o banco.
  const comoPessoa = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false },
  });

  const tipo = req.headers.get('content-type') ?? '';
  if (tipo.toLowerCase().startsWith('multipart/form-data')) {
    return enviar(req, admin, comoPessoa, responder, logger);
  }

  let body: { acao?: unknown; conhecimento_id?: unknown; agente_id?: unknown };
  try {
    body = await req.json();
  } catch {
    return responder({ ok: false, error: 'Invalid JSON body' }, 400);
  }
  if (body?.acao === 'remover') {
    const id = String(body.conhecimento_id ?? '').trim();
    if (!UUID_PATTERN.test(id)) return responder({ ok: false, error: 'conhecimento_id inválido.' }, 400);
    return remover(id, admin, comoPessoa, responder, logger);
  }
  if (body?.acao === 'apagar_agente') {
    const id = String(body.agente_id ?? '').trim();
    if (!UUID_PATTERN.test(id)) return responder({ ok: false, error: 'agente_id inválido.' }, 400);
    return apagarAgente(id, admin, comoPessoa, responder, logger);
  }
  return responder({ ok: false, error: 'Pedido desconhecido.' }, 400);
});
