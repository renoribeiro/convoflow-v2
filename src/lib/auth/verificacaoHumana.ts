/**
 * A verificação "não sou um robô" (Cloudflare Turnstile) nas entradas do
 * Supabase Auth (checkup 2026-12, item 3, S04).
 *
 * Quando a proteção está ligada no Supabase (Authentication › Attack
 * Protection), ele recusa entrar com senha, pedir o código de "Esqueci minha
 * senha" e qualquer outro envio de email de acesso sem a resposta do
 * Turnstile. A tela manda a resposta em `options.captchaToken`; cada resposta
 * vale uma vez só, por 5 minutos, e por isso o widget recomeça depois de cada
 * tentativa.
 *
 * O site manda a resposta ANTES de a proteção ser ligada no servidor: até lá o
 * Supabase só ignora o campo. Ligar a proteção é o último passo
 * (docs/RUNBOOK_seguranca_2026-12.md, "S04").
 */

/** As ações do Turnstile: só letras minúsculas, números, - e _. */
export const ACAO_ENTRAR = 'entrar';
export const ACAO_ESQUECI_A_SENHA = 'esqueci-senha';
export const ACAO_TROCAR_A_SENHA = 'trocar-senha';

export const VERIFICACAO_NAO_CARREGOU =
  'A verificação "não sou um robô" não carregou. Desligue o bloqueador de anúncios nesta página, confira a internet ou tente outro navegador.';

export const VERIFICACAO_RECUSADA =
  'A verificação "não sou um robô" não passou. Espere ela terminar (ou marque a caixa, se aparecer) e tente de novo.';

export const VERIFICACAO_ESPERANDO = 'Espere a verificação "não sou um robô" terminar e tente de novo.';

/** O Supabase recusou por falta (ou falha) da resposta do Turnstile. */
export function ehRecusaDaVerificacao(err: { message?: string; code?: string } | null | undefined): boolean {
  return err?.code === 'captcha_failed' || /captcha/i.test(err?.message ?? '');
}
