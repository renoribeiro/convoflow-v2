// =============================================================================
// aviso-legal (núcleo) — o email aos Gerentes quando os Termos e a Política mudam
// =============================================================================
// Migração 20261210000001. A edge function aviso-legal é só a casca. Cada
// chamada olha a linha do aviso e faz UMA coisa:
//
//   sem email de teste   manda um só, para a caixa do dono, e marca;
//   teste enviado        espera: nada sai até alguém gravar liberado_em;
//   liberado             um email por Conta, até acabar.
//
// Qual aviso: o do registro (src/lib/legal/avisoDosTermos.ts) cujo dia é HOJE em
// Brasília. Desde 2026-12-22 podem existir dois avisos correndo ao mesmo tempo;
// os emails de cada um só saem no dia dele, e os links levam à versão que ele
// anuncia (?versao=).
//
// Nunca dois emails para a mesma Conta, por três travas: a reserva no banco
// (aviso_legal_proxima_conta, chave primária por Conta), a Conta parada em
// "enviando" que não volta sozinha para a fila, e a chave de idempotência do
// Resend (o mesmo pedido repetido em 24 h devolve o primeiro email).
//
// No log e no banco só entram a Conta e a situação; nunca um endereço.
//
// As Contas de uma Revenda usariam a marca dela, mas Revenda não existe em
// produção (só no ramo feat/revenda): aqui a marca é sempre ConvoFlow.
//
// Sem Deno aqui: src/lib/legal/avisoLegal.test.ts testa tudo.
// =============================================================================

import {
  EMAIL_FECHO,
  EMAIL_LINKS,
  EMAIL_TITULO_DATAS,
  EMAIL_TITULO_EXPLICAM,
  EMAIL_TITULO_LINKS,
  avisoDoDia,
  dataBR,
  caminhoDaPolitica,
  caminhoDosTermos,
  fraseDaData,
  type AvisoDosTermos,
} from '../../../src/lib/legal/avisoDosTermos.ts';
import { EMAIL } from './report-core.ts';

/** O endereço do site nos links do email. */
export const SITE = 'https://www.convoflow.com.br';
/** Quem recebe a resposta de "é só responder este email": o contato dos Termos. */
export const RESPONDER_PARA = 'contato@convoflow.com.br';
/**
 * Quem recebe o email de TESTE de cada aviso: só a caixa de contato, fixa aqui.
 * Antes vinha do secret POLICY_WATCH_EMAIL_TO, que é da policy-watch e aponta
 * para outra caixa (decisão de 22/12/2026: o teste vai só para contato@).
 */
export const CAIXA_DO_TESTE: readonly string[] = [RESPONDER_PARA];
/** O Resend aceita 2 pedidos por segundo. */
export const PAUSA_ENTRE_ENVIOS_MS = 600;
/** Teto de segurança de um disparo: muito acima das Contas que existem. */
export const TETO_POR_DISPARO = 500;

export interface AvisoLegal {
  chave: string;
  data_do_aviso: string;
  vale_desde: string;
  teste_enviado_em: string | null;
  liberado_em: string | null;
}

export interface EmailDoAviso {
  to: string[];
  subject: string;
  html: string;
  text: string;
  replyTo: string;
  idempotencyKey: string;
}

export interface DepsDoAviso {
  agora: Date;
  caixaDeTeste: string[];
  lerAviso(chave: string): Promise<AvisoLegal | null>;
  marcarTeste(chave: string): Promise<void>;
  proximaConta(chave: string): Promise<{ contaId: string; emails: string[] } | null>;
  marcarConta(chave: string, contaId: string, situacao: 'enviado' | 'falhou'): Promise<void>;
  enviar(email: EmailDoAviso): Promise<void>;
  registrar(contaId: string, situacao: 'enviado' | 'falhou'): void;
  esperar(ms: number): Promise<void>;
}

export type ResultadoDoAviso =
  | { etapa: 'recusado'; motivo: 'sem_aviso' | 'datas_diferentes' | 'fora_do_dia' | 'sem_caixa_de_teste' }
  | { etapa: 'teste_enviado' }
  | { etapa: 'aguardando_liberacao' }
  | { etapa: 'envio'; enviados: number; falhas: number };

/** O dia de Brasília, "aaaa-mm-dd". */
export function diaDeBrasilia(agora: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}

/** O email, igual para o teste e para as Contas. */
export function montarEmailDoAviso(aviso: AvisoDosTermos): { subject: string; html: string; text: string } {
  const termos = `${SITE}${caminhoDosTermos(aviso)}`;
  const politica = `${SITE}${caminhoDaPolitica(aviso)}`;
  if (aviso.emailEmTopicos) return montarEmailEmTopicos(aviso, aviso.emailEmTopicos, termos, politica);
  const detalhes = [...aviso.emailDetalhes, fraseDaData(aviso.valeDesde)].join(' ');
  const p = (conteudo: string) =>
    `<p style="font-size:15px;line-height:1.6;color:${EMAIL.ink};margin:0 0 16px;">${conteudo}</p>`;
  const link = (url: string, nome: string) =>
    `<a href="${url}" style="color:${EMAIL.ink};font-weight:600;">${nome}</a>`;
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:${EMAIL.bg};font-family:${EMAIL.font.replace(/"/g, "'")};">
  <div style="max-width:600px;margin:0 auto;padding:24px;">
    <div style="background:${EMAIL.ink};border-radius:12px 12px 0 0;padding:20px 24px;color:${EMAIL.bg};font-size:20px;font-weight:700;">ConvoFlow</div>
    <div style="background:${EMAIL.card};border:1px solid ${EMAIL.border};border-top:none;border-radius:0 0 12px 12px;padding:24px 24px 8px;">
      ${p(aviso.emailAbertura)}
      ${p(detalhes)}
      ${p(`${EMAIL_LINKS} ${link(termos, 'Termos de Uso')} e ${link(politica, 'Política de Privacidade')}.`)}
      ${p(EMAIL_FECHO)}
    </div>
  </div>
</body></html>`;
  const text = [
    aviso.emailAbertura,
    detalhes,
    `${EMAIL_LINKS}\nTermos de Uso: ${termos}\nPolítica de Privacidade: ${politica}`,
    EMAIL_FECHO,
  ].join('\n\n');
  return { subject: aviso.assunto, html, text };
}

/**
 * O email em tópicos (aviso de 29/12/2026 em diante): curto para ler no celular.
 * Uma coluna só, letra de 16px, listas com recuo pequeno; nada lado a lado.
 */
function montarEmailEmTopicos(
  aviso: AvisoDosTermos,
  topicos: NonNullable<AvisoDosTermos['emailEmTopicos']>,
  termos: string,
  politica: string,
): { subject: string; html: string; text: string } {
  const explicam = topicos.explicam.map((t) => ({ rotulo: t.rotulo, texto: t.texto }));
  const datas = topicos.datas.map((d) => ({ rotulo: dataBR(d.dia), texto: d.texto }));
  const estiloTexto = `font-size:16px;line-height:1.55;color:${EMAIL.ink};`;
  const p = (conteudo: string, fundo = 18) => `<p style="${estiloTexto}margin:0 0 ${fundo}px;">${conteudo}</p>`;
  const titulo = (t: string) => `<p style="${estiloTexto}font-weight:700;margin:0 0 8px;">${t}</p>`;
  const lista = (itens: { rotulo: string; texto: string }[]) =>
    `<ul style="margin:0 0 18px;padding:0 0 0 20px;">${itens
      .map((i) => `<li style="${estiloTexto}margin:0 0 8px;"><strong>${i.rotulo}:</strong> ${i.texto}</li>`)
      .join('')}</ul>`;
  const link = (url: string, nome: string) =>
    `<p style="${estiloTexto}margin:0 0 8px;"><a href="${url}" style="color:${EMAIL.ink};font-weight:700;text-decoration:underline;">${nome}</a></p>`;
  const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:${EMAIL.bg};font-family:${EMAIL.font.replace(/"/g, "'")};">
  <div style="max-width:600px;margin:0 auto;padding:16px 12px;">
    <div style="background:${EMAIL.ink};border-radius:12px 12px 0 0;padding:16px 20px;color:${EMAIL.bg};font-size:20px;font-weight:700;">ConvoFlow</div>
    <div style="background:${EMAIL.card};border:1px solid ${EMAIL.border};border-top:none;border-radius:0 0 12px 12px;padding:20px 20px 4px;">
      ${p(aviso.emailAbertura)}
      ${titulo(EMAIL_TITULO_EXPLICAM)}
      ${lista(explicam)}
      ${titulo(EMAIL_TITULO_DATAS)}
      ${lista(datas)}
      ${titulo(EMAIL_TITULO_LINKS)}
      ${link(termos, 'Termos de Uso')}
      ${link(politica, 'Política de Privacidade')}
      <div style="height:10px;"></div>
      ${p(EMAIL_FECHO)}
    </div>
  </div>
</body></html>`;
  const marcador = (itens: { rotulo: string; texto: string }[]) =>
    itens.map((i) => `• ${i.rotulo}: ${i.texto}`).join('\n');
  const text = [
    aviso.emailAbertura,
    `${EMAIL_TITULO_EXPLICAM}\n${marcador(explicam)}`,
    `${EMAIL_TITULO_DATAS}\n${marcador(datas)}`,
    `${EMAIL_TITULO_LINKS}\nTermos de Uso: ${termos}\nPolítica de Privacidade: ${politica}`,
    EMAIL_FECHO,
  ].join('\n\n');
  return { subject: aviso.assunto, html, text };
}

export async function rodarAvisoLegal(deps: DepsDoAviso): Promise<ResultadoDoAviso> {
  // Só no dia do aviso: depois dele os 30 dias não fechariam mais.
  const doDia = avisoDoDia(diaDeBrasilia(deps.agora));
  if (!doDia) return { etapa: 'recusado', motivo: 'fora_do_dia' };

  const aviso = await deps.lerAviso(doDia.chave);
  if (!aviso) return { etapa: 'recusado', motivo: 'sem_aviso' };

  // A data do email tem de ser a mesma das páginas e do banco.
  if (aviso.data_do_aviso !== doDia.dataDoAviso || aviso.vale_desde !== doDia.valeDesde) {
    return { etapa: 'recusado', motivo: 'datas_diferentes' };
  }

  const corpo = montarEmailDoAviso(doDia);

  if (!aviso.teste_enviado_em) {
    if (deps.caixaDeTeste.length === 0) return { etapa: 'recusado', motivo: 'sem_caixa_de_teste' };
    await deps.enviar({
      ...corpo,
      to: deps.caixaDeTeste,
      replyTo: RESPONDER_PARA,
      idempotencyKey: `${aviso.chave}/teste`,
    });
    await deps.marcarTeste(aviso.chave);
    return { etapa: 'teste_enviado' };
  }

  if (!aviso.liberado_em) return { etapa: 'aguardando_liberacao' };

  let enviados = 0;
  let falhas = 0;
  for (let i = 0; i < TETO_POR_DISPARO; i++) {
    const conta = await deps.proximaConta(aviso.chave);
    if (!conta) break;
    if (i > 0) await deps.esperar(PAUSA_ENTRE_ENVIOS_MS);

    let saiu = false;
    try {
      await deps.enviar({
        ...corpo,
        to: conta.emails,
        replyTo: RESPONDER_PARA,
        idempotencyKey: `${aviso.chave}/${conta.contaId}`,
      });
      saiu = true;
    } catch {
      // O motivo do Resend pode citar o endereço: não vai para o log.
    }
    const situacao = saiu ? 'enviado' : 'falhou';
    if (saiu) enviados++;
    else falhas++;
    deps.registrar(conta.contaId, situacao);
    await deps.marcarConta(aviso.chave, conta.contaId, situacao);
  }
  return { etapa: 'envio', enviados, falhas };
}
