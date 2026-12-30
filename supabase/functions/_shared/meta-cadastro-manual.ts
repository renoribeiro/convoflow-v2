// =============================================================================
// Ordem do cadastro manual de número oficial (whatsapp-meta-setup,
// create_manual). S01, a parte que faltava (checkup 2026-12).
//
// Antes a função dizia "Este número já está no ConvoFlow" para QUALQUER pessoa
// que digitasse um código de número existente, antes de perguntar à Meta se a
// chave dela valia para aquele número. Dava para descobrir, sem ter acesso
// nenhum ao número, se ele era cliente do ConvoFlow.
//
// Agora:
//   1. a Meta confere a chave para o número;
//   2. só quem provou acesso fica sabendo que o número já existe aqui;
//   3. só então o app é inscrito na conta do WhatsApp Business.
// Quem não provou acesso recebe a MESMA frase de um número recusado pela Meta,
// e o texto da Meta nunca chega à tela (vai para o log).
//
// Sem Deno e sem import por URL: o Vitest importa este arquivo
// (src/lib/meta/cadastroManual.test.ts).
// =============================================================================

export const MSG_META_RECUSOU =
  'A Meta não confirmou esta chave para este número. Confira o código do número, o código da conta do WhatsApp Business e a chave de acesso, e tente de novo.';

export const MSG_JA_EXISTE =
  'Este número já está no ConvoFlow. Para reconectar, use o botão "Conectar com a Meta". Se ele não é seu, escreva para contato@convoflow.com.br.';

export const MSG_INSCRICAO_RECUSADA =
  'A Meta aceitou a chave, mas não deixou ligar o recebimento de mensagens nesta conta do WhatsApp Business. Confira se a chave tem a permissão whatsapp_business_management e tente de novo.';

export interface ValidacaoDaMeta {
  ok: boolean;
  /** Texto cru da Meta: só para o log. */
  detalhe?: string;
  phoneNumberDisplay?: string;
  verifiedName?: string;
}

export interface PassosDoCadastro {
  validarNaMeta(): Promise<ValidacaoDaMeta>;
  jaExiste(): Promise<boolean>;
  inscreverApp(): Promise<{ ok: boolean; detalhe?: string }>;
  log(motivo: string, detalhe?: string): void;
}

export type ResultadoDoCadastro =
  | { ok: true; validacao: ValidacaoDaMeta }
  | { ok: false; status: number; reason: 'meta_rejected' | 'already_exists'; error: string };

export async function conferirCadastroManual(p: PassosDoCadastro): Promise<ResultadoDoCadastro> {
  const validacao = await p.validarNaMeta();
  if (!validacao.ok) {
    p.log('meta recusou a chave', validacao.detalhe);
    return { ok: false, status: 400, reason: 'meta_rejected', error: MSG_META_RECUSOU };
  }
  if (await p.jaExiste()) {
    return { ok: false, status: 409, reason: 'already_exists', error: MSG_JA_EXISTE };
  }
  const inscricao = await p.inscreverApp();
  if (!inscricao.ok) {
    p.log('meta recusou a inscrição do app', inscricao.detalhe);
    return { ok: false, status: 400, reason: 'meta_rejected', error: MSG_INSCRICAO_RECUSADA };
  }
  return { ok: true, validacao };
}
