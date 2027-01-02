// =============================================================================
// revenda-cobranca: a cobrança da Revenda no Stripe (Revenda, fase F4,
// 01/12/2026). Aprovada pelos donos em 16/12/2026: a trava da produção e a da
// chave de teste do Stripe saíram em 18/12/2026 (docs/RUNBOOK_revenda_producao.md).
//
// POST { acao: 'resumo', revenda_id? }
//      Superadmin (revenda_id obrigatório) ou a própria Revenda: plano, Contas
//      ativas e cobradas, próxima fatura, faturas, cartão (marca e final).
// POST { acao: 'definir_atacado', revenda_id, centavos, nota? }      Superadmin
//      Preço PRÓPRIO desta Revenda: cria um preço novo no produto "Conta de
//      cliente", marcado com a Revenda, e troca no item sem proporcional.
// POST { acao: 'usar_atacado_padrao', revenda_id, nota? }            Superadmin
//      A Revenda deixa o preço próprio e volta a seguir o padrão.
// POST { acao: 'padrao' }                                            Superadmin
//      O preço padrão, quantas Revendas o seguem e o histórico dele.
// POST { acao: 'definir_atacado_padrao', centavos, nota? }           Superadmin
//      Troca o preço padrão: toda Revenda sem preço próprio passa a pagar o
//      novo a partir da próxima fatura, sem proporcional.
// POST { acao: 'criar_assinatura', revenda_id }                      Superadmin
//      Marca + "Conta de cliente" x Contas ativas, ao preço que vale (o próprio
//      ou o padrão; sem nenhum, recusa). A primeira fatura é cobrada na hora no
//      cartão que a Revenda cadastrou; se recusar, nada fica.
// POST { acao: 'sincronizar', revenda_id? }
//      Acerta a quantidade sem proporcional. Quem chama: o gatilho e o cron
//      (public.revenda_cobranca_kick, segredo do cron), o script de teste
//      (chave secreta) ou o Superadmin.
// POST { acao: 'portal' }            a própria Revenda: cadastrar ou trocar o cartão
// POST { acao: 'pagar_pendente' }    a própria Revenda: cobrar agora a fatura em aberto
// POST { acao: 'nota_pdf', fatura, revenda_id? }  Superadmin ou a própria Revenda:
//      link curto (2 min) do PDF da nota fiscal da fatura
//
// Quem pode: perguntado ao banco COMO A PESSOA (public.revenda_quem_chama).
// Decisões e regras em _shared/revenda-cobranca.ts (testadas no Vitest).
//
// Segredos: STRIPE_SECRET_KEY, STRIPE_PRICE_REVENDA_MARCA,
// STRIPE_PRODUCT_REVENDA_CONTA, STRIPE_PORTAL_REVENDA (opcional) e APP_URL.
// =============================================================================

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.121.0';
import Stripe from 'npm:stripe@14.14.0';
import { corsDaOrigem } from '../_shared/validation.ts';
import { createLogger } from '../_shared/logger.ts';
import { MSG_SEGUNDO_PASSO, SEGUNDO_PASSO_CODE, superadminSemSegundoPasso } from '../_shared/segundo-passo.ts';
import { MSG_REVENDA_DESLIGADA, REVENDA_DESLIGADA_CODE, revendaLigada } from '../_shared/revenda-ligada.ts';
import { cronSecretLoader, decideBackendCaller, secretKeys } from '../_shared/backend-caller.ts';
import {
  ENV_PORTAL,
  ENV_PRECO_MARCA,
  ENV_PRODUTO_CONTA,
  RecusaDaCobranca,
  abrirPortal,
  alvoDaAcao,
  criarAssinatura,
  definirAtacado,
  definirAtacadoPadrao,
  notaPdf,
  pagarPendente,
  resumo,
  resumoDoPadrao,
  sincronizar,
  usarAtacadoPadrao,
  type DepsDaCobranca,
} from '../_shared/revenda-cobranca.ts';

const logger = createLogger();

Deno.serve(async (req: Request) => {
  const origem = req.headers.get('origin');
  const cors = await corsDaOrigem(origem);
  const json = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: { code: 'metodo', message: 'Use POST.' } }, 405);

  const getEnv = (k: string) => Deno.env.get(k);
  const url = getEnv('SUPABASE_URL') ?? '';
  const anon = getEnv('SUPABASE_ANON_KEY') ?? '';
  const servico = getEnv('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const chaveStripe = getEnv('STRIPE_SECRET_KEY') ?? '';
  if (!url || !anon || !servico) return json({ error: { code: 'ambiente', message: 'Servidor sem configuração.' } }, 500);
  if (!chaveStripe) {
    return json({ error: { code: 'nao_configurado', message: 'A cobrança das Revendas está sem a chave do Stripe.' } }, 503);
  }

  const admin = createClient(url, servico, { auth: { persistSession: false, autoRefreshToken: false } });

  let corpo: Record<string, unknown>;
  try {
    corpo = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: { code: 'pedido', message: 'Pedido inválido.' } }, 400);
  }

  // Desligada, nada chega ao Stripe: a chave dele é a mesma das Contas diretas.
  // O gatilho e o cron ouvem 200, para não virar erro repetido nos registros.
  if (!(await revendaLigada(admin))) {
    const doServidor = await decideBackendCaller(req.headers, {
      secretKeys: secretKeys(getEnv),
      loadCronSecret: cronSecretLoader(admin),
    });
    if (doServidor.ok) return json({ desligada: true });
    return json({ error: { code: REVENDA_DESLIGADA_CODE, message: MSG_REVENDA_DESLIGADA } }, 403);
  }

  const stripe = new Stripe(chaveStripe, { apiVersion: '2024-12-18.acacia' as Stripe.LatestApiVersion, httpClient: Stripe.createFetchHttpClient() });
  const deps = (usuarioId: string | null): DepsDaCobranca => ({
    stripe,
    db: admin,
    precoMarca: getEnv(ENV_PRECO_MARCA) || null,
    produtoConta: getEnv(ENV_PRODUTO_CONTA) || null,
    portalConfig: getEnv(ENV_PORTAL) || null,
    previaDaFatura: async (subscriptionId: string) => {
      const r = await fetch('https://api.stripe.com/v1/invoices/create_preview', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${chaveStripe}`,
          'Stripe-Version': '2024-12-18.acacia',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ subscription: subscriptionId }).toString(),
      });
      const j = (await r.json()) as Record<string, unknown>;
      if (!r.ok) throw new Error(`prévia da fatura: ${(j?.error as { message?: string } | undefined)?.message ?? r.status}`);
      return j;
    },
    // Volta do portal: o domínio de onde a pessoa veio, só se for um endereço
    // liberado (o mesmo que o CORS aceita); senão, o site padrão.
    siteUrl: (origem && /^https:\/\//.test(origem) && (cors as Record<string, string>)['Access-Control-Allow-Origin'] === origem ? origem : null)
      ?? getEnv('APP_URL') ?? '',
    usuarioId,
    agora: () => new Date(),
    agentesIa: async (revendaId: string) => {
      const { data: contas, error } = await admin.rpc('revenda_agentes_ia_contas', { p_revenda: revendaId });
      // Banco sem a 20261209100001: a cobrança da Revenda segue como sempre.
      if (error?.code === 'PGRST202') return null;
      if (error) throw new Error(`Agentes de IA: ${error.message}`);
      const { data: p, error: e2 } = await admin.from('agentes_ia_plataforma').select('stripe_produto_id, stripe_preco_id').maybeSingle();
      if (e2) throw new Error(`Agentes de IA: ${e2.message}`);
      return { produtoId: p?.stripe_produto_id ?? null, precoId: p?.stripe_preco_id ?? null, contas: Number(contas) || 0 };
    },
    log: (nivel, msg, extra) => logger[nivel](msg, extra),
    ambienteDaNota: getEnv('NFSE_AMBIENTE') === 'producao' ? 'producao' : getEnv('NFSE_AMBIENTE') === 'restrita' ? 'restrita' : null,
    linkDoArquivo: async (caminho: string, segundos: number) => {
      const { data, error } = await admin.storage.from('notas-fiscais').createSignedUrl(caminho, segundos);
      if (error || !data?.signedUrl) throw new Error('link da nota não gerado');
      return data.signedUrl;
    },
  });

  const resposta = async (fazer: () => Promise<unknown>) => {
    try {
      return json(await fazer());
    } catch (erro) {
      if (erro instanceof RecusaDaCobranca) return json({ error: { code: erro.codigo, message: erro.message } }, erro.status);
      logger.error('revenda-cobranca falhou', { erro: String((erro as Error)?.message ?? erro) });
      return json({ error: { code: 'interno', message: 'Não deu certo agora. Tente de novo em alguns minutos.' } }, 500);
    }
  };

  // O gatilho, o cron e o script de teste: só sincronizar.
  const backend = await decideBackendCaller(req.headers, {
    secretKeys: secretKeys(getEnv),
    loadCronSecret: cronSecretLoader(admin),
  });
  if (backend.ok) {
    if (corpo?.acao !== 'sincronizar') return json({ error: { code: 'acao', message: 'Ação desconhecida.' } }, 400);
    const pedida = typeof corpo.revenda_id === 'string' ? corpo.revenda_id : null;
    return resposta(() => sincronizar(deps(null), pedida));
  }

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return json({ error: { code: 'sem_login', message: 'Entre de novo para continuar.' } }, 401);
  const { data: quem, error: erroDoLogin } = await admin.auth.getUser(token);
  if (erroDoLogin || !quem?.user) return json({ error: { code: 'sem_login', message: 'Entre de novo para continuar.' } }, 401);

  const comoPessoa = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return resposta(async () => {
    const { data, error } = await comoPessoa.rpc('revenda_quem_chama');
    if (error) throw new RecusaDaCobranca(503, 'alcance', 'Não foi possível conferir o seu acesso agora. Tente de novo.');
    const linha = (Array.isArray(data) ? data[0] : data) as { superadmin?: boolean; revenda_id?: string | null } | null;
    if (linha?.superadmin === true && superadminSemSegundoPasso('superadmin', req.headers.get('Authorization'))) {
      throw new RecusaDaCobranca(403, SEGUNDO_PASSO_CODE, MSG_SEGUNDO_PASSO);
    }
    const alvo = alvoDaAcao(corpo?.acao, { superadmin: linha?.superadmin === true, revendaId: linha?.revenda_id ?? null }, corpo?.revenda_id);
    const d = deps(quem.user.id);
    switch (alvo.acao) {
      case 'resumo':
        return await resumo(d, alvo.revendaId as string, linha?.superadmin === true);
      case 'definir_atacado':
        return await definirAtacado(d, alvo.revendaId as string, corpo.centavos, corpo.nota);
      case 'usar_atacado_padrao':
        return await usarAtacadoPadrao(d, alvo.revendaId as string, corpo.nota);
      case 'padrao':
        return await resumoDoPadrao(d);
      case 'definir_atacado_padrao':
        return await definirAtacadoPadrao(d, corpo.centavos, corpo.nota);
      case 'criar_assinatura':
        return await criarAssinatura(d, alvo.revendaId as string);
      case 'sincronizar':
        return await sincronizar(d, alvo.revendaId);
      case 'portal':
        return await abrirPortal(d, alvo.revendaId as string);
      case 'pagar_pendente':
        return await pagarPendente(d, alvo.revendaId as string);
      case 'nota_pdf':
        return await notaPdf(d, alvo.revendaId as string, corpo.fatura);
    }
  });
});
