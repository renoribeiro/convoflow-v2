// =============================================================================
// revenda-painel.ts: as decisões da função revenda-painel (Revenda, fase F6).
//
// O QUE A FUNÇÃO FAZ (só o que precisa do servidor; o resto do painel são
// funções do banco chamadas direto pela tela, com a mesma regra de alcance)
//   criar_conta     a Revenda (ou o Superadmin por ela) cria a Conta de um
//                   cliente e convida o primeiro Gerente, com o convite da
//                   marca (F3). Convite que falha desfaz a Conta.
//   convidar_login  o Superadmin cria o primeiro login de uma Revenda; a
//                   Revenda convida mais logins dela mesma.
//   reenviar_convite      (F7) o Gerente de uma Conta da Revenda que ainda não
//                   aceitou recebe o convite de novo, com a marca.
//   trocar_email_gerente  (F7) troca o email do Gerente de uma Conta:
//                   convite ainda não aceito: o email muda e o convite vai
//                   para o novo (o convite é a confirmação no novo email);
//                   Gerente que já entrou: a troca só vale com DUAS
//                   confirmações, a do email novo e a do Gerente de hoje (no
//                   email de hoje). Sem a do Gerente, a Revenda poderia pôr um
//                   email dela e entrar na Conta, e ela nunca vê dado de
//                   dentro das Contas (decisão dos donos, 28/11/2026).
//   confirmar_email (F7, sem login) o clique num dos dois links. Com os dois
//                   lados confirmados, o servidor troca o email no Auth e
//                   derruba as sessões abertas daquele login.
//
// QUEM PODE: a função pergunta ao banco COMO A PESSOA (o token dela), por
// public.revenda_quem_chama(): é a mesma minha_revenda_id() das regras de
// acesso (login de Revenda ATIVO). A criação da Conta confere de novo no banco
// (public.revenda_criar_conta recebe quem pediu e recusa quem não pode).
//
// Arquivo puro (sem Deno e sem import por URL): o Vitest testa em
// src/lib/revenda/revendaPainel.test.ts.
// =============================================================================

import { billingDetailsMissing, type BillingDetailsRow } from './billing-details.ts';
import { contaSlug } from './conta-slug.ts';
import { emailDaTrocaParaOAtual, emailDaTrocaParaONovo, type EmailMontado } from './emails-de-acesso.ts';
import type { MarcaNaMensagem } from './marca-nas-mensagens.ts';

export class RecusaDoPainel extends Error {
  constructor(public status: number, public codigo: string, mensagem: string) {
    super(mensagem);
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^@\s<>"',;]+@[^@\s<>"',;]+\.[^@\s<>"',;]+$/;

export interface QuemChama {
  superadmin: boolean;
  revendaId: string | null;
}

/** A Revenda sobre a qual o pedido age. Superadmin escolhe; a Revenda, só a dela. */
export function revendaDoPedido(quem: QuemChama, pedida: unknown): string {
  const pedidaOk = typeof pedida === 'string' && UUID.test(pedida) ? pedida : null;
  if (quem.superadmin) {
    if (!pedidaOk) throw new RecusaDoPainel(400, 'revenda', 'Escolha a Revenda.');
    return pedidaOk;
  }
  if (!quem.revendaId) {
    throw new RecusaDoPainel(403, 'so_revenda', 'Só a própria Revenda, com login ativo, faz isto.');
  }
  if (pedida != null && pedidaOk !== quem.revendaId) {
    throw new RecusaDoPainel(403, 'so_revenda', 'Só a própria Revenda, com login ativo, faz isto.');
  }
  return quem.revendaId;
}

export interface Pessoa {
  email: string;
  nome: string;
  sobrenome: string;
}

/** Email e nome de quem vai ser convidado. */
export function pessoaDoPedido(raw: unknown): Pessoa {
  const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const email = typeof p.email === 'string' ? p.email.trim().toLowerCase() : '';
  if (!EMAIL.test(email) || email.length > 254) {
    throw new RecusaDoPainel(400, 'email', 'Confira o email de quem vai receber o convite.');
  }
  const nome = typeof p.nome === 'string' ? p.nome.trim().replace(/\s+/g, ' ') : '';
  const sobrenome = typeof p.sobrenome === 'string' ? p.sobrenome.trim().replace(/\s+/g, ' ') : '';
  if (nome.length < 2 || nome.length > 60 || sobrenome.length > 80) {
    throw new RecusaDoPainel(400, 'nome', 'Informe o nome de quem vai receber o convite.');
  }
  return { email, nome, sobrenome };
}

/** O nome da Conta, limpo. O banco confere de novo (2 a 80 letras). */
export function nomeDaConta(raw: unknown): string {
  const nome = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : '';
  if (nome.length < 2 || nome.length > 80) {
    throw new RecusaDoPainel(400, 'nome_da_conta', 'Informe o nome da Conta (de 2 a 80 letras).');
  }
  return nome;
}

const CAMPOS_FISCAIS = [
  'person_type', 'tax_id', 'legal_name', 'cep', 'street', 'number', 'complement',
  'district', 'city', 'city_ibge_code', 'state', 'invoice_email',
] as const;

/**
 * Os dados fiscais da Conta, só os campos conhecidos. A conferência fina
 * (documento, CEP, UF) é a do gatilho do banco; aqui só se recusa cedo o que
 * falta, com a mesma lista do checkout (billing-details.ts).
 */
export function dadosFiscaisDoPedido(raw: unknown): BillingDetailsRow {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const limpo: Record<string, string | null> = {};
  for (const campo of CAMPOS_FISCAIS) {
    const v = d[campo];
    limpo[campo] = typeof v === 'string' && v.trim() ? v.trim().slice(0, 200) : null;
  }
  // Mesma normalização leve do formulário: só números no documento e no CEP.
  if (limpo.tax_id) limpo.tax_id = limpo.tax_id.replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (limpo.cep) limpo.cep = limpo.cep.replace(/\D/g, '');
  if (limpo.person_type) limpo.person_type = limpo.person_type.toLowerCase();
  // A Conta de cliente da Revenda nunca recebe nota do ConvoFlow (a nota sai
  // para a Revenda): sem a confirmação da cidade do CPF.
  const faltando = billingDetailsMissing(limpo as BillingDetailsRow, { exigirCidadeDoCpf: false });
  if (faltando.length > 0) {
    throw new RecusaDoPainel(400, 'dados_fiscais',
      'Preencha os dados fiscais da Conta: CPF ou CNPJ, nome ou razão social, endereço completo e o email da nota.');
  }
  return limpo as BillingDetailsRow;
}

/** O que vai no convite do primeiro Gerente (o banco cria o perfil por isto). */
export function metadataDoGerente(contaId: string, p: Pessoa): Record<string, unknown> {
  return {
    first_name: p.nome,
    last_name: p.sobrenome,
    role: 'gerente',
    tenant_id: contaId,
    parent_id: null,
    status: 'pending',
    invite_intent_active: true,
  };
}

/** O que vai no convite de um login de Revenda (sem Conta, preso à Revenda). */
export function metadataDaRevenda(revendaId: string, p: Pessoa): Record<string, unknown> {
  return {
    first_name: p.nome,
    last_name: p.sobrenome,
    role: 'revenda',
    revenda_id: revendaId,
    status: 'pending',
    invite_intent_active: true,
  };
}

/** Erro do banco para a resposta: o banco já fala pt-BR e nunca põe o documento. */
export function recusaDoBanco(erro: { code?: string; message?: string } | null | undefined): RecusaDoPainel {
  const msg = (erro?.message ?? '').trim();
  switch (erro?.code) {
    case '42501':
      return new RecusaDoPainel(403, 'sem_permissao', msg || 'Sem permissão para isto.');
    case 'P0002':
      return new RecusaDoPainel(404, 'nao_encontrado', msg || 'Não encontrado.');
    case '22023':
    case '23514':
      return new RecusaDoPainel(400, 'dados', msg || 'Confira os dados e tente de novo.');
    default:
      return new RecusaDoPainel(500, 'interno', 'Não deu certo agora. Tente de novo em alguns minutos.');
  }
}

/** Convite que o Auth recusou: email repetido tem frase própria. */
export function recusaDoConvite(erro: { message?: string; status?: number; code?: string } | null | undefined): RecusaDoPainel {
  const texto = `${erro?.code ?? ''} ${erro?.message ?? ''}`.toLowerCase();
  if (texto.includes('already') || texto.includes('exists') || texto.includes('registered')) {
    return new RecusaDoPainel(409, 'email_em_uso', 'Este email já tem login no sistema. Use outro email.');
  }
  return new RecusaDoPainel(502, 'convite', 'O convite não saiu. Tente de novo em alguns minutos.');
}

// ----------------------------------------------------------------- execução
export interface DependenciasDoPainel {
  /** Quem chama, perguntado ao banco com o token da pessoa. */
  quemChama(): Promise<QuemChama>;
  /** O id do usuário do token (já conferido pelo Auth). */
  usuarioId: string;
  criarConta(args: {
    revenda: string; por: string; nome: string; slug: string; dados: BillingDetailsRow;
  }): Promise<{ id: string | null; erro: { code?: string; message?: string } | null }>;
  desfazerConta(contaId: string): Promise<boolean>;
  convidar(email: string, metadata: Record<string, unknown>): Promise<{ ok: boolean; erro?: { message?: string; status?: number; code?: string } | null }>;
  sufixo(): string;
}

export async function criarContaDoCliente(deps: DependenciasDoPainel, corpo: Record<string, unknown>) {
  const quem = await deps.quemChama();
  const revenda = revendaDoPedido(quem, corpo.revenda_id);
  const nome = nomeDaConta(corpo.nome);
  const dados = dadosFiscaisDoPedido(corpo.dados_fiscais);
  const gerente = pessoaDoPedido(corpo.gerente);

  let criada = await deps.criarConta({ revenda, por: deps.usuarioId, nome, slug: contaSlug(nome, deps.sufixo()), dados });
  // Endereço interno repetido (muito raro): outra tentativa com outro sufixo.
  if (criada.erro?.code === '23505') {
    criada = await deps.criarConta({ revenda, por: deps.usuarioId, nome, slug: contaSlug(nome, deps.sufixo()), dados });
  }
  if (criada.erro || !criada.id) throw recusaDoBanco(criada.erro);

  const convite = await deps.convidar(gerente.email, metadataDoGerente(criada.id, gerente));
  if (!convite.ok) {
    // Sem Gerente a Conta não tem dono: desfaz para não deixar Conta órfã.
    await deps.desfazerConta(criada.id);
    throw recusaDoConvite(convite.erro);
  }
  return { ok: true, conta_id: criada.id, gerente_email: gerente.email };
}

export async function convidarLoginDaRevenda(deps: DependenciasDoPainel, corpo: Record<string, unknown>) {
  const quem = await deps.quemChama();
  const revenda = revendaDoPedido(quem, corpo.revenda_id);
  const pessoa = pessoaDoPedido(corpo);
  const convite = await deps.convidar(pessoa.email, metadataDaRevenda(revenda, pessoa));
  if (!convite.ok) throw recusaDoConvite(convite.erro);
  return { ok: true, email: pessoa.email };
}

// ------------------------------------------------- F7: convite e troca de email
export interface GerenteDaConta {
  perfilId: string;
  userId: string;
  status: string;
  email: string;
  nome: string | null;
  sobrenome: string | null;
  revendaId: string;
}

export interface DependenciasDaConta extends DependenciasDoPainel {
  /** Confere COMO A PESSOA que a Conta é da Revenda dela (revenda_conta_dados). Lança a recusa. */
  conferirConta(contaId: string): Promise<void>;
  gerenteDaConta(contaId: string): Promise<GerenteDaConta | null>;
  emailEmUso(email: string): Promise<boolean>;
  /** Troca o email no Auth. `confirmado` só depois das duas confirmações. */
  trocarEmailDoLogin(userId: string, email: string, confirmado: boolean): Promise<{ ok: boolean; erro?: { message?: string; status?: number; code?: string } | null }>;
  registrar(revendaId: string, contaId: string, acao: 'convite_reenviado' | 'email_trocado'): Promise<void>;
  pedirTroca(a: { contaId: string; emailNovo: string; hashNovo: string; hashAtual: string }): Promise<string>;
  cancelarTroca(id: string): Promise<void>;
  marcaDaConta(contaId: string): Promise<MarcaNaMensagem>;
  /** Envia (ou guarda no ensaio). Lança se não saiu. */
  enviarEmail(email: EmailMontado, marca: MarcaNaMensagem): Promise<void>;
  gerarCodigo(): string;
  hashDoCodigo(codigo: string): Promise<string>;
}

const contaDoPedido = (raw: unknown): string => {
  if (typeof raw !== 'string' || !UUID.test(raw)) throw new RecusaDoPainel(400, 'conta', 'Escolha a Conta.');
  return raw;
};

async function gerenteConferido(deps: DependenciasDaConta, corpo: Record<string, unknown>) {
  const quem = await deps.quemChama();
  revendaDoPedido(quem, corpo.revenda_id);
  const conta = contaDoPedido(corpo.conta_id);
  await deps.conferirConta(conta);
  const gerente = await deps.gerenteDaConta(conta);
  if (!gerente) throw new RecusaDoPainel(404, 'sem_gerente', 'Esta Conta ainda não tem Gerente.');
  return { conta, gerente };
}

const convitePendente = (g: GerenteDaConta) => g.status === 'pending';

export async function reenviarConvite(deps: DependenciasDaConta, corpo: Record<string, unknown>) {
  const { conta, gerente } = await gerenteConferido(deps, corpo);
  if (!convitePendente(gerente)) {
    throw new RecusaDoPainel(409, 'ja_entrou',
      'O Gerente já entrou no sistema: não há convite para reenviar. Se ele esqueceu a senha, ele usa "Esqueci minha senha" na tela de entrada.');
  }
  const convite = await deps.convidar(gerente.email, metadataDoGerente(conta, {
    email: gerente.email, nome: gerente.nome ?? '', sobrenome: gerente.sobrenome ?? '',
  }));
  if (!convite.ok) throw recusaDoConvite(convite.erro);
  await deps.registrar(gerente.revendaId, conta, 'convite_reenviado');
  return { ok: true, situacao: 'convite_reenviado', email: gerente.email };
}

export async function trocarEmailDoGerente(deps: DependenciasDaConta, corpo: Record<string, unknown>) {
  const { conta, gerente } = await gerenteConferido(deps, corpo);
  const novo = typeof corpo.email === 'string' ? corpo.email.trim().toLowerCase() : '';
  if (!EMAIL.test(novo) || novo.length > 254) {
    throw new RecusaDoPainel(400, 'email', 'Confira o novo email do Gerente.');
  }
  if (novo === gerente.email.toLowerCase()) {
    throw new RecusaDoPainel(400, 'mesmo_email', 'Este já é o email do Gerente.');
  }
  if (await deps.emailEmUso(novo)) {
    throw new RecusaDoPainel(409, 'email_em_uso', 'Este email já tem login no sistema. Use outro email.');
  }

  if (convitePendente(gerente)) {
    // Ninguém entrou ainda: o convite para o email novo é a confirmação.
    const troca = await deps.trocarEmailDoLogin(gerente.userId, novo, false);
    if (!troca.ok) throw recusaDoConvite(troca.erro);
    const convite = await deps.convidar(novo, metadataDoGerente(conta, {
      email: novo, nome: gerente.nome ?? '', sobrenome: gerente.sobrenome ?? '',
    }));
    if (!convite.ok) {
      // Convite que não saiu: o email volta a ser o de antes.
      await deps.trocarEmailDoLogin(gerente.userId, gerente.email, false);
      throw recusaDoConvite(convite.erro);
    }
    await deps.registrar(gerente.revendaId, conta, 'email_trocado');
    return { ok: true, situacao: 'convite_enviado', email: novo };
  }

  // O Gerente já entrou: duas confirmações.
  const codigoNovo = deps.gerarCodigo();
  const codigoAtual = deps.gerarCodigo();
  const id = await deps.pedirTroca({
    contaId: conta, emailNovo: novo,
    hashNovo: await deps.hashDoCodigo(codigoNovo), hashAtual: await deps.hashDoCodigo(codigoAtual),
  });
  const marca = await deps.marcaDaConta(conta);
  try {
    await deps.enviarEmail(emailDaTrocaParaONovo(marca, novo, codigoNovo), marca);
    await deps.enviarEmail(emailDaTrocaParaOAtual(marca, gerente.email, codigoAtual, novo), marca);
  } catch {
    await deps.cancelarTroca(id);
    throw new RecusaDoPainel(502, 'email', 'Os emails de confirmação não saíram. Nada mudou; tente de novo em alguns minutos.');
  }
  return { ok: true, situacao: 'aguardando_confirmacao', email: novo };
}

/** O código do link: 32 bytes em base64url (43 letras). */
export const CODIGO_DA_TROCA = /^[A-Za-z0-9_-]{43}$/;

export interface ResultadoDaConfirmacao {
  situacao: 'invalido' | 'falta_outro' | 'pronta';
  lado?: 'novo' | 'atual';
  troca_id?: string;
  user_id?: string;
  email_novo?: string;
}

export interface DependenciasDaConfirmacao {
  hashDoCodigo(codigo: string): Promise<string>;
  confirmar(hash: string): Promise<ResultadoDaConfirmacao>;
  trocarEmailDoLogin(userId: string, email: string, confirmado: boolean): Promise<{ ok: boolean; erro?: { message?: string; status?: number; code?: string } | null }>;
  encerrarSessoes(userId: string): Promise<void>;
  trocaAplicada(id: string): Promise<void>;
}

/** O clique num link da troca. Sem login: quem tem o código confirma o lado dele. */
export async function confirmarTrocaDeEmail(deps: DependenciasDaConfirmacao, corpo: Record<string, unknown>) {
  const codigo = typeof corpo.codigo === 'string' ? corpo.codigo.trim() : '';
  if (!CODIGO_DA_TROCA.test(codigo)) {
    throw new RecusaDoPainel(400, 'link_invalido', 'Este link não vale mais. Peça uma nova troca a quem cuida da sua Conta.');
  }
  const r = await deps.confirmar(await deps.hashDoCodigo(codigo));
  if (r.situacao === 'invalido') {
    throw new RecusaDoPainel(400, 'link_invalido', 'Este link não vale mais. Peça uma nova troca a quem cuida da sua Conta.');
  }
  if (r.situacao === 'falta_outro') return { ok: true, situacao: 'falta_outro', lado: r.lado };
  if (!r.user_id || !r.email_novo || !r.troca_id) {
    throw new RecusaDoPainel(500, 'interno', 'Não deu certo agora. Tente de novo em alguns minutos.');
  }
  const troca = await deps.trocarEmailDoLogin(r.user_id, r.email_novo, true);
  if (!troca.ok) {
    const texto = `${troca.erro?.code ?? ''} ${troca.erro?.message ?? ''}`.toLowerCase();
    if (texto.includes('already') || texto.includes('exists') || texto.includes('registered')) {
      throw new RecusaDoPainel(409, 'email_em_uso', 'O novo email passou a ter outro login no sistema. A troca não foi feita.');
    }
    throw new RecusaDoPainel(502, 'troca', 'Não deu certo agora. Clique no link de novo em alguns minutos.');
  }
  await deps.encerrarSessoes(r.user_id);
  await deps.trocaAplicada(r.troca_id);
  return { ok: true, situacao: 'trocado' };
}
