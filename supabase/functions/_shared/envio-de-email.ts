// =============================================================================
// envio-de-email — o transporte dos emails com marca (Revenda, fase F3): o
// email de login (email-de-acesso) e o relatório (send-report e o
// agendador). Os outros emails do servidor (alertas para a equipe, nota
// fiscal) continuam com o envio que já tinham.
//
// Dois modos:
//   - Resend (o normal): RESEND_API_KEY, o mesmo provedor e a mesma conta que
//     a produção já usa nos relatórios e no SMTP do login. Sem custo novo: o
//     volume é o mesmo que já sai hoje.
//   - ENSAIO (só no projeto de teste): com o segredo EMAIL_ENSAIO=1 nada é
//     enviado; o email montado é guardado no balde PRIVADO `emails-ensaio`
//     para conferência. Esse balde só existe no banco de teste
//     (scripts/revenda-teste/emails-ensaio.mjs); se o segredo aparecer em
//     outro projeto, a gravação falha e o envio falha alto, nunca em silêncio.
//
// Arquivo puro (sem Deno): o Vitest testa em src/lib/marca/emailsDeAcesso.test.ts.
// =============================================================================

import { sendViaResend } from './report-core.ts';

export interface EmailParaEnviar {
  de: string;
  para: string[];
  assunto: string;
  html: string;
  texto?: string;
  responderPara?: string;
  anexos?: Array<{ filename: string; content: string }>;
}

export type Transporte = (e: EmailParaEnviar) => Promise<string | null>;

/** Grava um arquivo no balde de ensaio. Quem chama passa o cliente do servidor. */
export type GuardarNoEnsaio = (nome: string, conteudo: string) => Promise<void>;

export const BALDE_DE_ENSAIO = 'emails-ensaio';

/** Nome do arquivo de ensaio: hora + tipo + sorteio, nada da pessoa. */
export function nomeDoArquivoDeEnsaio(agora: Date, sorteio: string): string {
  const hora = agora.toISOString().replace(/[:.]/g, '-');
  return `${hora}-${sorteio.replace(/[^a-z0-9]/gi, '').slice(0, 12)}.json`;
}

/**
 * O transporte deste ambiente, ou null quando não há como enviar (quem chama
 * falha alto com a frase dele).
 */
export function transporteDeEmail(
  getEnv: (k: string) => string | undefined,
  guardar?: GuardarNoEnsaio,
): Transporte | null {
  if (getEnv('EMAIL_ENSAIO') === '1') {
    if (!guardar) return null;
    return async (e) => {
      const sorteio = Math.random().toString(36).slice(2);
      const nome = nomeDoArquivoDeEnsaio(new Date(), sorteio);
      await guardar(nome, JSON.stringify({
        de: e.de,
        para: e.para,
        responderPara: e.responderPara ?? null,
        assunto: e.assunto,
        html: e.html,
        texto: e.texto ?? null,
        anexos: (e.anexos ?? []).map((a) => a.filename),
      }));
      return `ensaio:${nome}`;
    };
  }
  const chave = getEnv('RESEND_API_KEY');
  if (!chave) return null;
  return (e) =>
    sendViaResend({
      apiKey: chave,
      from: e.de,
      to: e.para,
      subject: e.assunto,
      html: e.html,
      text: e.texto,
      replyTo: e.responderPara,
      attachments: e.anexos,
    });
}
