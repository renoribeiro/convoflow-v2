// =============================================================================
// avisos-de-atraso — os emails que a Revenda recebe durante a tolerância de 7
// dias (Revenda, fase F5). Dias 1, 5 e 7 do atraso, um de cada por atraso.
//
// QUEM FALA COM QUEM
//   É a plataforma (o ConvoFlow) avisando a Revenda sobre o pagamento DELA.
//   O email vem com a cara da marca da Revenda (logo, cores, nome no topo),
//   pelo mesmo caminho dos emails da F3 (montagem em emails-de-acesso.ts,
//   transporte em envio-de-email.ts, ensaio no projeto de teste). O remetente
//   e a assinatura são os do ConvoFlow: a resposta vem para nós.
//   Destino: o email de suporte da marca e, desde a F7 (30/11/2026), os
//   logins ATIVOS da Revenda (painel da F6), num email só. O contato de
//   cobrança do Stripe entra com a F4.
//
// O QUE O CLIENTE DA REVENDA VÊ: nada. Estes emails vão só para a Revenda.
//
// QUEM DECIDE O QUE ESTÁ DEVIDO: o banco (public.revendas_para_avisar, migração
// 20261127000004). Aqui só monta, reserva, envia e fecha. A reserva garante um
// email por aviso mesmo com duas rodadas ao mesmo tempo; envio que falha
// solta a reserva e a próxima rodada (de hora em hora) tenta de novo.
//
// Arquivo puro (sem Deno e sem import por URL): o Vitest testa em
// src/lib/revenda/avisosDeAtraso.test.ts.
// =============================================================================

import { EMAIL_SUPORTE_CONVOFLOW, NOME_CONVOFLOW } from '../../../src/lib/marca/padrao.ts';
import { TOLERANCIA_DIAS } from '../../../src/lib/revenda/tolerancia.ts';
import {
  marcaConvoFlow,
  marcaNaMensagem,
  remetenteComMarca,
  type ContextoDaMarca,
  type MarcaNaMensagem,
} from './marca-nas-mensagens.ts';
import { montarEmailComMarca, type EmailMontado } from './emails-de-acesso.ts';
import type { Transporte } from './envio-de-email.ts';

/** Uma linha de public.revendas_para_avisar. */
export interface AvisoDevido {
  revenda_id: string;
  atraso_numero: number;
  dia: number;
  em_atraso_desde: string;
  dias_de_atraso: number;
  bloqueia_em: string;
  contas_afetadas: number;
  marca_ativa: boolean;
  nome: string | null;
  logo_path: string | null;
  cor_primaria: string | null;
  cor_secundaria: string | null;
  email_suporte: string | null;
  /** Logins ativos da Revenda (F7). Pode faltar em resposta antiga. */
  emails_logins?: string[] | null;
}

const EMAIL = /^[^@\s<>"',;]+@[^@\s<>"',;]+\.[^@\s<>"',;]+$/;
const DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-11-27" -> "27/11/2026". Texto estranho volta como veio. */
export function dataBr(iso: string): string {
  const m = DATA.exec(String(iso ?? '').slice(0, 10));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso ?? '');
}

/** A data ISO menos n dias (sem fuso: é só o calendário). */
function diasAntes(iso: string, n: number): string {
  const m = DATA.exec(String(iso ?? '').slice(0, 10));
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - n));
  return d.toISOString().slice(0, 10);
}

/** A marca que o email mostra: a da Revenda se ligada; senão o ConvoFlow. */
export function marcaDoAviso(aviso: AvisoDevido, ctx: ContextoDaMarca): MarcaNaMensagem {
  if (!aviso.marca_ativa || !aviso.nome) return marcaConvoFlow(ctx);
  return marcaNaMensagem(
    {
      nome: aviso.nome,
      logo_path: aviso.logo_path,
      cor_primaria: aviso.cor_primaria,
      cor_secundaria: aviso.cor_secundaria,
      email_suporte: aviso.email_suporte,
      dominio: null,
    },
    ctx,
  );
}

const contas = (n: number) => (n === 1 ? '1 Conta de cliente' : `${n} Contas de cliente`);

/** Para quem vai o aviso: suporte da marca e logins ativos, sem repetir, só email válido. */
export function destinosDoAviso(aviso: AvisoDevido): string[] {
  const todos = [aviso.email_suporte, ...(Array.isArray(aviso.emails_logins) ? aviso.emails_logins : [])];
  const vistos = new Set<string>();
  const destinos: string[] = [];
  for (const bruto of todos) {
    const e = typeof bruto === 'string' ? bruto.trim().toLowerCase() : '';
    if (!EMAIL.test(e) || e.length > 120 || vistos.has(e)) continue;
    vistos.add(e);
    destinos.push(e);
  }
  return destinos.slice(0, 20);
}

/**
 * O email do aviso, ou null quando não há para quem mandar (nem suporte nem
 * login válido). Texto sem hífen nem travessão, em pt-BR.
 */
export function emailDoAviso(aviso: AvisoDevido, ctx: ContextoDaMarca): (EmailMontado & { destinos: string[] }) | null {
  const destinos = destinosDoAviso(aviso);
  if (destinos.length === 0) return null;
  const para = destinos[0] ?? '';

  const marca = marcaDoAviso(aviso, ctx);
  const nome = aviso.nome?.trim() || 'sua marca';
  const desde = dataBr(aviso.em_atraso_desde);
  const bloqueio = dataBr(aviso.bloqueia_em);
  const ultimoLivre = dataBr(diasAntes(aviso.bloqueia_em, 1));
  const restam = Math.max(0, TOLERANCIA_DIAS - aviso.dias_de_atraso);
  const ultimoDia = aviso.dia >= TOLERANCIA_DIAS;
  const afetadas = Math.max(0, Number(aviso.contas_afetadas) || 0);

  const assunto = ultimoDia
    ? `${nome}: hoje é o último dia antes do bloqueio dos seus clientes`
    : `${nome}: pagamento em atraso, seus clientes funcionam até ${ultimoLivre}`;

  const paragrafos = [
    `O pagamento da marca ${nome} ao ${NOME_CONVOFLOW} está em atraso desde ${desde}.`,
    ultimoDia
      ? `Hoje é o último dia de tolerância. As Contas dos seus clientes funcionam normalmente até o fim do dia.`
      : `As Contas dos seus clientes continuam funcionando normalmente até ${ultimoLivre} (${restam === 1 ? 'falta 1 dia' : `faltam ${restam} dias`}).`,
    afetadas > 0
      ? `Se o pagamento não for confirmado, a partir de ${bloqueio} ${contas(afetadas)} ${afetadas === 1 ? 'fica bloqueada' : 'ficam bloqueadas'} até o pagamento. Seus clientes não recebem nenhum aviso antes disso; a tela de bloqueio deles mostra o seu suporte.`
      : `Se o pagamento não for confirmado, a partir de ${bloqueio} as Contas dos seus clientes ficam bloqueadas até o pagamento.`,
    'Assim que o pagamento é confirmado, tudo volta na hora. Se você já pagou, responda este email com o comprovante.',
  ];

  const montado = montarEmailComMarca(marca, para, assunto, {
    titulo: assunto,
    previa: ultimoDia ? `O bloqueio começa em ${bloqueio}.` : `Seus clientes funcionam até ${ultimoLivre}.`,
    cabecalho: ultimoDia ? 'Último dia antes do bloqueio' : 'Pagamento em atraso',
    paragrafos,
    rodape: 'Você recebe este aviso porque este é o email de suporte da sua marca ou o seu login no painel da Revenda.',
    assinatura: { nome: `Equipe ${NOME_CONVOFLOW}`, email: EMAIL_SUPORTE_CONVOFLOW },
  });
  return { ...montado, destinos };
}

// ── A rodada ─────────────────────────────────────────────────────────────────

export interface BancoDosAvisos {
  // deno-lint-ignore no-explicit-any
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: any; error: { message?: string } | null }>;
}

export interface DependenciasDosAvisos {
  db: BancoDosAvisos;
  ctx: ContextoDaMarca;
  /** Remetente configurado (AUTH_EMAIL_FROM ou REPORT_FROM_EMAIL). */
  remetente: string | null | undefined;
  enviar: Transporte | null;
  log?: (nivel: 'info' | 'warn' | 'error', msg: string, extra?: Record<string, unknown>) => void;
  agora?: Date;
}

export interface ResumoDosAvisos {
  devidos: number;
  enviados: number;
  ensaio: number;
  sem_destino: number;
  falhas: number;
  ja_reservados: number;
}

export class SemComoEnviar extends Error {}

/** Envia os avisos devidos. Nunca devolve email nem nome: só contagens. */
export async function enviarAvisosPendentes(deps: DependenciasDosAvisos): Promise<ResumoDosAvisos> {
  const remetente = (deps.remetente ?? '').trim();
  if (!deps.enviar || !remetente) {
    throw new SemComoEnviar('Sem provedor de email ou sem remetente configurado: nenhum aviso foi reservado.');
  }
  const { data, error } = await deps.db.rpc('revendas_para_avisar', {
    p_agora: (deps.agora ?? new Date()).toISOString(),
  });
  if (error) throw new Error(error.message ?? 'revendas_para_avisar sem resposta');

  const resumo: ResumoDosAvisos = { devidos: 0, enviados: 0, ensaio: 0, sem_destino: 0, falhas: 0, ja_reservados: 0 };
  for (const aviso of (Array.isArray(data) ? data : []) as AvisoDevido[]) {
    resumo.devidos++;
    const chave = { p_revenda_id: aviso.revenda_id, p_atraso_numero: aviso.atraso_numero, p_dia: aviso.dia };
    const reserva = await deps.db.rpc('revenda_aviso_reservar', chave);
    if (reserva.error) {
      resumo.falhas++;
      deps.log?.('warn', 'aviso de atraso: reserva falhou', { dia: aviso.dia });
      continue;
    }
    if (reserva.data !== true) {
      resumo.ja_reservados++;
      continue;
    }

    const email = emailDoAviso(aviso, deps.ctx);
    let resultado: 'enviado' | 'ensaio' | 'sem_destino' | 'falhou';
    if (!email) {
      resultado = 'sem_destino';
    } else {
      try {
        const id = await deps.enviar({
          de: remetenteComMarca(remetente, { nome: NOME_CONVOFLOW, padrao: true }),
          para: email.destinos,
          assunto: email.assunto,
          html: email.html,
          texto: email.texto,
        });
        resultado = typeof id === 'string' && id.startsWith('ensaio:') ? 'ensaio' : 'enviado';
      } catch (e) {
        resultado = 'falhou';
        deps.log?.('warn', 'aviso de atraso: envio falhou', { dia: aviso.dia, erro: e instanceof Error ? e.message : String(e) });
      }
    }

    const fim = await deps.db.rpc('revenda_aviso_concluir', { ...chave, p_resultado: resultado });
    if (fim.error) deps.log?.('error', 'aviso de atraso: não fechou a reserva', { dia: aviso.dia });
    if (resultado === 'enviado') resumo.enviados++;
    else if (resultado === 'ensaio') resumo.ensaio++;
    else if (resultado === 'sem_destino') resumo.sem_destino++;
    else resumo.falhas++;
  }
  return resumo;
}
