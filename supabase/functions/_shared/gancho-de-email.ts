// =============================================================================
// gancho-de-email — o miolo da função email-de-acesso (Revenda, fase F3).
//
// O Supabase Auth chama a função a cada email de login (Send Email Hook,
// planos Free e Pro). Com o gancho ligado, o Supabase não envia mais nada:
// quem envia somos nós, com a marca da Conta da pessoa.
//
// SEGURANÇA
//   O pedido é assinado no padrão Standard Webhooks (cabeçalhos webhook-id,
//   webhook-timestamp e webhook-signature, HMAC-SHA256 com o segredo
//   "v1,whsec_<base64>" gerado para o gancho). Sem assinatura válida, ou com
//   hora a mais de 5 minutos da nossa, nada sai: 401. O segredo fica no
//   segredo SEND_EMAIL_HOOK_SECRETS da função (vários, separados por "|",
//   para trocar sem parar).
//
// RESPOSTA
//   200 com {} quando saiu. Erro: JSON { error: { http_code, message } } e o
//   Supabase devolve erro para quem pediu o email (a tela mostra a frase
//   dela; manage-user registra em auth_email_failures, como antes).
//
// Arquivo puro (sem Deno): o Vitest testa em src/lib/marca/emailsDeAcesso.test.ts.
// =============================================================================

import { emailsDoPedido, type PedidoDoGancho } from './emails-de-acesso.ts';
import {
  buscarMarcaDoUsuario,
  remetenteComMarca,
  responderParaDaMarca,
  type BancoDaMarca,
  type ContextoDaMarca,
} from './marca-nas-mensagens.ts';
import type { Transporte } from './envio-de-email.ts';

export const TOLERANCIA_DA_HORA_S = 5 * 60;

const codificador = new TextEncoder();

function base64ParaBytes(b64: string): Uint8Array | null {
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

function bytesParaBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function iguaisEmTempoConstante(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** As chaves do segredo: "v1,whsec_<b64>" (ou só "<b64>"), várias com "|". */
export function chavesDoSegredo(segredos: string | undefined): Uint8Array[] {
  return (segredos ?? '')
    .split('|')
    .map((s) => s.trim().replace(/^v1,/, '').replace(/^whsec_/, ''))
    .filter(Boolean)
    .map(base64ParaBytes)
    .filter((k): k is Uint8Array => k !== null && k.length > 0);
}

async function assinar(chave: Uint8Array, conteudo: string): Promise<string> {
  const k = await crypto.subtle.importKey('raw', chave as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, codificador.encode(conteudo));
  return bytesParaBase64(new Uint8Array(sig));
}

export interface Cabecalhos {
  get(nome: string): string | null;
}

/** Assinatura do padrão Standard Webhooks (o que o Supabase Auth manda). */
export async function assinaturaValida(
  corpo: string,
  cabecalhos: Cabecalhos,
  segredos: string | undefined,
  agoraEmSegundos: number,
): Promise<boolean> {
  const id = cabecalhos.get('webhook-id');
  const hora = cabecalhos.get('webhook-timestamp');
  const assinaturas = cabecalhos.get('webhook-signature');
  if (!id || !hora || !assinaturas || !/^\d{1,12}$/.test(hora)) return false;
  if (Math.abs(agoraEmSegundos - Number(hora)) > TOLERANCIA_DA_HORA_S) return false;
  const chaves = chavesDoSegredo(segredos);
  if (chaves.length === 0) return false;
  const recebidas = assinaturas
    .split(' ')
    .map((s) => s.trim())
    .filter((s) => s.startsWith('v1,'))
    .map((s) => s.slice(3));
  if (recebidas.length === 0) return false;
  const conteudo = `${id}.${hora}.${corpo}`;
  for (const chave of chaves) {
    const esperada = await assinar(chave, conteudo);
    if (recebidas.some((r) => iguaisEmTempoConstante(r, esperada))) return true;
  }
  return false;
}

/** Para os testes e para quem quiser chamar a função à mão no ambiente de teste. */
export async function assinarPedido(corpo: string, segredo: string, id: string, hora: number): Promise<string> {
  const [chave] = chavesDoSegredo(segredo);
  if (!chave) throw new Error('segredo inválido');
  return `v1,${await assinar(chave, `${id}.${hora}.${corpo}`)}`;
}

export interface DependenciasDoGancho {
  segredos: string | undefined;
  /** Remetente configurado (AUTH_EMAIL_FROM, ou REPORT_FROM_EMAIL). */
  remetente: string | undefined;
  db: BancoDaMarca;
  ctx: ContextoDaMarca;
  /** null quando não há como enviar (sem chave do provedor). */
  enviar: Transporte | null;
  agoraEmSegundos?: () => number;
  log?: (nivel: 'info' | 'warn' | 'error', msg: string, extra?: Record<string, unknown>) => void;
}

export interface RespostaDoGancho {
  status: number;
  corpo: Record<string, unknown>;
}

const FRASE_DE_ERRO = 'O email não saiu agora. Tente de novo em alguns minutos.';

function erro(status: number, mensagem: string): RespostaDoGancho {
  return { status, corpo: { error: { http_code: status, message: mensagem } } };
}

/** Só o domínio do email, para o registro (nunca o endereço inteiro). */
function dominioDoEmail(e: string | null | undefined): string | null {
  const i = (e ?? '').lastIndexOf('@');
  return i > 0 ? (e as string).slice(i + 1).toLowerCase() : null;
}

export async function tratarPedidoDoGancho(
  pedido: { metodo: string; cabecalhos: Cabecalhos; corpo: string },
  deps: DependenciasDoGancho,
): Promise<RespostaDoGancho> {
  const log = deps.log ?? (() => {});
  if (pedido.metodo !== 'POST') return erro(405, 'Só POST.');

  const agora = (deps.agoraEmSegundos ?? (() => Math.floor(Date.now() / 1000)))();
  if (!(await assinaturaValida(pedido.corpo, pedido.cabecalhos, deps.segredos, agora))) {
    log('warn', 'email-de-acesso: assinatura recusada');
    return erro(401, 'Assinatura inválida.');
  }

  let dados: PedidoDoGancho;
  try {
    dados = JSON.parse(pedido.corpo) as PedidoDoGancho;
  } catch {
    return erro(400, 'Corpo inválido.');
  }
  const tipo = dados?.email_data?.email_action_type;
  if (!dados?.user?.id || typeof tipo !== 'string') return erro(400, 'Corpo sem pessoa ou sem tipo.');

  if (!deps.enviar || !deps.remetente) {
    log('error', 'email-de-acesso: sem como enviar (RESEND_API_KEY ou AUTH_EMAIL_FROM ausente)', { tipo });
    return erro(500, FRASE_DE_ERRO);
  }

  const meta = dados.user.user_metadata ?? {};
  // A dica do convite: a Conta (Gerente, Gestor, Atendente) ou, no login de
  // Revenda (F6), a Revenda. O banco distingue pelo id (marca_do_usuario).
  const dica = typeof meta.tenant_id === 'string'
    ? meta.tenant_id
    : typeof meta.revenda_id === 'string' ? meta.revenda_id : null;
  const marca = await buscarMarcaDoUsuario(deps.db, dados.user.id, dica, deps.ctx);

  const emails = emailsDoPedido(dados, marca);
  if (emails.length === 0) {
    // Tipo sem email (ou sem endereço): nada a enviar. Não trava o login.
    log('warn', 'email-de-acesso: pedido sem email para enviar', { tipo });
    return { status: 200, corpo: {} };
  }

  const de = remetenteComMarca(deps.remetente, marca);
  const responderPara = responderParaDaMarca(marca);
  try {
    for (const e of emails) {
      await deps.enviar({ de, para: [e.para], assunto: e.assunto, html: e.html, texto: e.texto, responderPara });
    }
  } catch (err) {
    log('error', 'email-de-acesso: o envio falhou', {
      tipo,
      dominio: dominioDoEmail(dados.user.email),
      erro: err instanceof Error ? err.message.slice(0, 200) : 'desconhecido',
    });
    return erro(500, FRASE_DE_ERRO);
  }

  log('info', 'email-de-acesso: enviado', {
    tipo,
    marca: marca.padrao ? 'convoflow' : 'revenda',
    noDominioDaMarca: marca.noDominioDaMarca,
    quantos: emails.length,
  });
  return { status: 200, corpo: {} };
}
