// =============================================================================
// dados-fiscais-receita — a cidade do CNPJ na Receita, logo depois de salvar
// =============================================================================
// POST com a sessão do usuário (Authorization: Bearer <jwt>):
//   {conta_id} → {situacao, receita?}
//   {revenda: true, revenda_id?} → o mesmo, para os dados fiscais da Revenda
//     (login da Revenda: a dela, sem revenda_id; superadmin: a do revenda_id)
//     situacao: 'mesma_cidade' | 'cidade_diferente' | 'sem_resposta' | 'cpf' | 'sem_dados'
//     receita (quando houve consulta): {cidade, uf}
//
// Quem chama: o Gerente da Conta (a tela de dados para a nota fiscal) ou o
// superadmin. O alcance é conferido ANTES de olhar a linha: Conta de outro e
// Conta que não existe recebem a mesma resposta (403).
//
// O que faz: lê os dados para a nota com a chave do servidor; se for CNPJ,
// consulta BrasilAPI e, sem resposta, Minha Receita (_shared/nfse/
// cidade-da-receita.ts) e guarda a cidade da Receita, o endereço, a data e a
// fonte na mesma linha (colunas que só o servidor grava, gatilho
// ab_tenant_billing_details_cidade). Consulta de menos de 1 minuto atrás é
// reaproveitada (clique repetido não vira consulta repetida).
//
// Sem a trava da Conta sem acesso: é o caminho do pagamento (os dados são
// exigidos antes de assinar). Nenhum documento vai para log ou resposta.
// verify_jwt = false: a função confere o login no próprio código.
// =============================================================================

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3';
import { createLogger } from '../_shared/logger.ts';
import { corsDaOrigem } from '../_shared/validation.ts';
import { MSG_SEGUNDO_PASSO, superadminSemSegundoPasso } from '../_shared/segundo-passo.ts';
import { consultarCnpjNaReceita } from '../_shared/nfse/cidade-da-receita.ts';

// O endereço do site que chamou (com ou sem www) volta na resposta: com o
// cabeçalho fixo, o navegador no www recusava a resposta e a conferência da
// cidade não rodava na tela (corrigido em 2026-12-17;
// src/lib/access/corsDoSite.test.ts guarda).
const respostas = (cors: Record<string, string>) => {
  const json = (status: number, corpo: unknown) =>
    new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
  const erro = (status: number, mensagem: string) => json(status, { error: mensagem });
  return { json, erro };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REAPROVEITA_MS = 60_000;

serve(async (req) => {
  const corsHeaders = await corsDaOrigem(req.headers.get('origin'));
  const { json, erro } = respostas(corsHeaders);
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return erro(405, 'Método não permitido.');
  const logger = createLogger(req);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return erro(401, 'Entre no sistema de novo.');
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const comoUsuario = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false } });
  const { data: u } = await comoUsuario.auth.getUser(token);
  if (!u?.user) return erro(401, 'Entre no sistema de novo.');

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return erro(400, 'Pedido inválido.');
  }
  const daRevenda = corpo.revenda === true;
  const idPedido = (v: unknown) => (typeof v === 'string' && UUID.test(v) ? v : null);

  const servico = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });

  // Alcance primeiro. Conta: Gerente ativo dela, ou superadmin. Revenda: login
  // ativo dela (a própria), ou superadmin (a do revenda_id).
  const { data: perfil } = await servico.from('profiles').select('role, status, tenant_id, revenda_id').eq('user_id', u.user.id).maybeSingle();
  const ativo = perfil?.status === 'active';
  let alvo: string | null = null;
  if (daRevenda) {
    const pedido = idPedido(corpo.revenda_id);
    if (ativo && perfil?.role === 'superadmin') alvo = pedido;
    else if (ativo && perfil?.role === 'revenda' && perfil?.revenda_id && (!pedido || pedido === perfil.revenda_id)) alvo = perfil.revenda_id;
    if (!alvo) return erro(403, 'Só a própria Revenda faz isso.');
  } else {
    const contaId = idPedido(corpo.conta_id);
    if (!contaId) return erro(400, 'Pedido inválido.');
    if (!(ativo && (perfil?.role === 'superadmin' || (perfil?.role === 'gerente' && perfil?.tenant_id === contaId)))) {
      return erro(403, 'Só o Gerente da Conta faz isso.');
    }
    alvo = contaId;
  }
  const tabela = daRevenda ? 'revenda_dados_fiscais' : 'tenant_billing_details';
  const chave = daRevenda ? 'revenda_id' : 'tenant_id';
  // Código do celular do Superadmin (desligado até SUPERADMIN_EXIGE_AAL2=true).
  if (superadminSemSegundoPasso(perfil?.role, req.headers.get('Authorization'))) return erro(403, MSG_SEGUNDO_PASSO);

  const { data: linha, error } = await servico
    .from(tabela)
    .select('person_type, tax_id, city_ibge_code, receita_city_ibge_code, receita_consultada_em, receita_endereco')
    .eq(chave, alvo)
    .maybeSingle();
  if (error) {
    logger.error('dados-fiscais-receita: leitura falhou', { erro: error.message });
    return erro(500, 'Não foi possível conferir agora. Tente de novo.');
  }
  if (!linha) return json(200, { situacao: 'sem_dados' });
  if (linha.person_type !== 'cnpj') return json(200, { situacao: 'cpf' });

  const comparar = (ibgeReceita: string, endereco: { city?: string; state?: string } | null) =>
    json(200, {
      situacao: ibgeReceita === linha.city_ibge_code ? 'mesma_cidade' : 'cidade_diferente',
      receita: { cidade: endereco?.city ?? null, uf: endereco?.state ?? null },
    });

  const recente = linha.receita_consultada_em && Date.now() - new Date(linha.receita_consultada_em).getTime() < REAPROVEITA_MS;
  if (recente && linha.receita_city_ibge_code) return comparar(linha.receita_city_ibge_code, linha.receita_endereco);

  const r = await consultarCnpjNaReceita(linha.tax_id, fetch);
  if (!r.ok) {
    logger.info('dados-fiscais-receita: Receita sem resposta', { motivo: r.motivo });
    return json(200, { situacao: 'sem_resposta' });
  }
  const { error: e2 } = await servico
    .from(tabela)
    .update({
      receita_city_ibge_code: r.cidadeIbge,
      receita_endereco: r.endereco,
      receita_consultada_em: new Date().toISOString(),
      receita_fonte: r.fonte,
    })
    .eq(chave, alvo)
    .eq('tax_id', linha.tax_id);
  if (e2) logger.error('dados-fiscais-receita: gravação falhou', { erro: e2.message });
  logger.info('dados-fiscais-receita: consultado', { fonte: r.fonte, mesma: r.cidadeIbge === linha.city_ibge_code });
  return comparar(r.cidadeIbge, r.endereco);
});
