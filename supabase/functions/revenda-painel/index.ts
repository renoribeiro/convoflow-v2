// =============================================================================
// revenda-painel: o que o painel da Revenda precisa do servidor (fase F6,
// 28/11/2026). Aprovada pelos donos em 16/12/2026: a trava da produção saiu em
// 18/12/2026 (docs/RUNBOOK_revenda_producao.md).
//
// POST { acao: 'criar_conta', revenda_id?, nome, dados_fiscais, gerente: { email, nome, sobrenome } }
//      Revenda (a dela) ou Superadmin (revenda_id obrigatório). Cria a Conta do
//      cliente (sem assinatura, sem teste) e convida o primeiro Gerente; o
//      email do convite sai com a marca da Revenda (gancho da F3).
// POST { acao: 'convidar_login', revenda_id?, email, nome, sobrenome }
//      Superadmin (o primeiro login de uma Revenda) ou a própria Revenda.
// POST { acao: 'reenviar_convite', conta_id }                  (F7)
// POST { acao: 'trocar_email_gerente', conta_id, email }       (F7)
//      A própria Revenda (ou o Superadmin). Conta conferida COMO A PESSOA.
// POST { acao: 'confirmar_email', codigo }   SEM LOGIN          (F7)
//      O clique num dos dois links da troca de email do Gerente.
//
// Quem pode: perguntado ao banco COMO A PESSOA (public.revenda_quem_chama, a
// mesma minha_revenda_id das regras). Nada aqui lê dado de dentro de Conta.
// O resto do painel (lista, editar, suspender, logins, marca) são funções do
// banco que a tela chama direto, com a mesma regra.
//
// Decisões em _shared/revenda-painel.ts (testadas no Vitest).
// =============================================================================

import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.121.0';
import { corsDaOrigem } from '../_shared/validation.ts';
import { createLogger } from '../_shared/logger.ts';
import { MSG_SEGUNDO_PASSO, SEGUNDO_PASSO_CODE, superadminSemSegundoPasso } from '../_shared/segundo-passo.ts';
import { MSG_REVENDA_DESLIGADA, REVENDA_DESLIGADA_CODE, revendaLigada } from '../_shared/revenda-ligada.ts';
import { sufixoAleatorio } from '../_shared/conta-slug.ts';
import {
  RecusaDoPainel,
  confirmarTrocaDeEmail,
  convidarLoginDaRevenda,
  criarContaDoCliente,
  reenviarConvite,
  trocarEmailDoGerente,
  type DependenciasDaConta,
  type ResultadoDaConfirmacao,
} from '../_shared/revenda-painel.ts';
import {
  buscarMarcaDaConta,
  contextoDoAmbiente,
  remetenteComMarca,
  responderParaDaMarca,
} from '../_shared/marca-nas-mensagens.ts';
import { BALDE_DE_ENSAIO, transporteDeEmail } from '../_shared/envio-de-email.ts';

/** sha256 em hexadecimal (o banco guarda só isto do código do link). */
async function hashDoCodigo(codigo: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codigo)));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
/** 32 bytes aleatórios em base64url (43 letras). */
function gerarCodigo(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const logger = createLogger();

Deno.serve(async (req: Request) => {
  const cors = await corsDaOrigem(req.headers.get('origin'));
  const json = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: { code: 'metodo', message: 'Use POST.' } }, 405);

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const servico = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !anon || !servico) {
    return json({ error: { code: 'ambiente', message: 'Servidor sem configuração.' } }, 500);
  }

  const admin = createClient(url, servico, { auth: { persistSession: false, autoRefreshToken: false } });
  const getEnv = (k: string) => Deno.env.get(k);
  const trocarEmailDoLogin = async (userId: string, email: string, confirmado: boolean) => {
    const { error } = await admin.auth.admin.updateUserById(userId, confirmado ? { email, email_confirm: true } : { email });
    if (error) logger.warn('revenda-painel: troca de email recusada pelo Auth', { status: error.status, code: error.code });
    return { ok: !error, erro: error };
  };
  const erroDoBanco = (onde: string, error: { code?: string } | null) => {
    if (!error) return;
    logger.error(`revenda-painel: ${onde} falhou`, { code: error.code });
    throw new RecusaDoPainel(500, 'interno', 'Não deu certo agora. Tente de novo em alguns minutos.');
  };

  let corpo: Record<string, unknown>;
  try {
    corpo = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: { code: 'pedido', message: 'Pedido inválido.' } }, 400);
  }

  // Desligada, a função não faz nada (nem o clique do link de troca de email).
  if (!(await revendaLigada(admin))) {
    return json({ error: { code: REVENDA_DESLIGADA_CODE, message: MSG_REVENDA_DESLIGADA } }, 403);
  }

  const resposta = async (fazer: () => Promise<unknown>) => {
    try {
      return json(await fazer());
    } catch (erro) {
      if (erro instanceof RecusaDoPainel) {
        return json({ error: { code: erro.codigo, message: erro.message } }, erro.status);
      }
      logger.error('revenda-painel falhou', { erro: String(erro) });
      return json({ error: { code: 'interno', message: 'Não deu certo agora. Tente de novo em alguns minutos.' } }, 500);
    }
  };

  // Sem login: o clique num link da troca de email. Quem tem o código confirma
  // o lado dele; nada além disso é alcançável por aqui.
  if (corpo?.acao === 'confirmar_email') {
    return resposta(() => confirmarTrocaDeEmail({
      hashDoCodigo,
      async confirmar(hash) {
        const { data, error } = await admin.rpc('revenda_troca_de_email_confirmar', { p_hash: hash });
        erroDoBanco('confirmar troca', error);
        return (data ?? { situacao: 'invalido' }) as ResultadoDaConfirmacao;
      },
      trocarEmailDoLogin,
      async encerrarSessoes(userId) {
        const { error } = await admin.rpc('revenda_encerrar_sessoes', { p_user: userId });
        if (error) logger.error('revenda-painel: encerrar sessões falhou', { code: error.code });
      },
      async trocaAplicada(id) {
        const { error } = await admin.rpc('revenda_troca_de_email_aplicada', { p_troca: id });
        erroDoBanco('fechar troca', error);
      },
    }, corpo));
  }

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return json({ error: { code: 'sem_login', message: 'Entre de novo para continuar.' } }, 401);

  const { data: quem, error: erroDoLogin } = await admin.auth.getUser(token);
  if (erroDoLogin || !quem?.user) {
    return json({ error: { code: 'sem_login', message: 'Entre de novo para continuar.' } }, 401);
  }
  const usuarioId = quem.user.id;
  const comoPessoa = createClient(url, anon, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const guardar = async (nome: string, conteudo: string) => {
    const { error } = await admin.storage
      .from(BALDE_DE_ENSAIO)
      .upload(nome, new Blob([conteudo], { type: 'application/json' }), { contentType: 'application/json', upsert: false });
    if (error) throw new Error(`ensaio: ${error.message}`);
  };
  const ctx = contextoDoAmbiente(getEnv);

  const deps: DependenciasDaConta = {
    usuarioId,
    async quemChama() {
      const { data, error } = await comoPessoa.rpc('revenda_quem_chama');
      if (error) throw new RecusaDoPainel(503, 'alcance', 'Não foi possível conferir o seu acesso agora. Tente de novo.');
      const linha = (Array.isArray(data) ? data[0] : data) as { superadmin?: boolean; revenda_id?: string | null } | null;
      if (linha?.superadmin === true && superadminSemSegundoPasso('superadmin', req.headers.get('Authorization'))) {
        throw new RecusaDoPainel(403, SEGUNDO_PASSO_CODE, MSG_SEGUNDO_PASSO);
      }
      return { superadmin: linha?.superadmin === true, revendaId: linha?.revenda_id ?? null };
    },
    async criarConta({ revenda, por, nome, slug, dados }) {
      const { data, error } = await admin.rpc('revenda_criar_conta', {
        p_revenda: revenda, p_por: por, p_nome: nome, p_slug: slug, p_dados_fiscais: dados,
      });
      return { id: typeof data === 'string' ? data : null, erro: error };
    },
    async desfazerConta(contaId) {
      const { data, error } = await admin.rpc('revenda_desfazer_conta', { p_conta: contaId });
      if (error) logger.error('revenda-painel: desfazer Conta falhou', { code: error.code });
      return data === true;
    },
    async convidar(email, metadata) {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: metadata });
      if (error || !data?.user) {
        logger.warn('revenda-painel: convite recusado', { status: error?.status, code: error?.code });
        return { ok: false, erro: error };
      }
      return { ok: true };
    },
    sufixo: sufixoAleatorio,
    async conferirConta(contaId) {
      // COMO A PESSOA: a mesma regra das telas (Conta de outra Revenda e Conta
      // que não existe dão a mesma recusa).
      const { error } = await comoPessoa.rpc('revenda_conta_dados', { p_conta: contaId });
      if (error) {
        if (error.code === '42501' || error.code === 'P0002') {
          throw new RecusaDoPainel(403, 'sem_permissao', 'Esta Conta não é de um cliente da sua Revenda.');
        }
        erroDoBanco('conferir Conta', error);
      }
    },
    async gerenteDaConta(contaId) {
      const { data, error } = await admin.rpc('revenda_gerente_da_conta', { p_conta: contaId });
      erroDoBanco('gerente da Conta', error);
      const g = (Array.isArray(data) ? data[0] : data) as Record<string, string | null> | null;
      if (!g?.perfil_id || !g.user_id || !g.email || !g.revenda_id) return null;
      return {
        perfilId: g.perfil_id, userId: g.user_id, status: g.status ?? '', email: g.email,
        nome: g.nome ?? null, sobrenome: g.sobrenome ?? null, revendaId: g.revenda_id,
      };
    },
    async emailEmUso(email) {
      const { data, error } = await admin.rpc('revenda_email_em_uso', { p_email: email });
      erroDoBanco('email em uso', error);
      return data === true;
    },
    trocarEmailDoLogin,
    async registrar(revendaId, contaId, acao) {
      const { error } = await admin.from('revenda_contas_registro')
        .insert({ revenda_id: revendaId, conta_id: contaId, acao, feito_por: usuarioId });
      if (error) logger.error('revenda-painel: registro falhou', { code: error.code });
    },
    async pedirTroca(a) {
      const { data, error } = await admin.rpc('revenda_troca_de_email_pedir', {
        p_conta: a.contaId, p_email_novo: a.emailNovo, p_hash_novo: a.hashNovo, p_hash_atual: a.hashAtual, p_por: usuarioId,
      });
      erroDoBanco('pedir troca', error);
      return data as string;
    },
    async cancelarTroca(id) {
      await admin.from('revenda_trocas_de_email').update({ cancelado_em: new Date().toISOString() }).eq('id', id);
    },
    marcaDaConta: (contaId) => buscarMarcaDaConta(admin, contaId, ctx),
    async enviarEmail(email, marca) {
      const enviar = transporteDeEmail(getEnv, guardar);
      const remetente = getEnv('AUTH_EMAIL_FROM') || getEnv('REPORT_FROM_EMAIL');
      if (!enviar || !remetente) throw new Error('sem envio de email configurado');
      await enviar({
        de: remetenteComMarca(remetente, marca),
        para: [email.para],
        assunto: email.assunto,
        html: email.html,
        texto: email.texto,
        responderPara: responderParaDaMarca(marca),
      });
    },
    gerarCodigo,
    hashDoCodigo,
  };

  return resposta(async () => {
    switch (corpo?.acao) {
      case 'criar_conta':
        return await criarContaDoCliente(deps, corpo);
      case 'convidar_login':
        return await convidarLoginDaRevenda(deps, corpo);
      case 'reenviar_convite':
        return await reenviarConvite(deps, corpo);
      case 'trocar_email_gerente':
        return await trocarEmailDoGerente(deps, corpo);
      default:
        throw new RecusaDoPainel(400, 'acao', 'Ação desconhecida.');
    }
  });
});
