/**
 * Segundo passo na entrada: o código de 6 dígitos do aplicativo do celular
 * (checkup 2026-12, item 3, S02).
 *
 * Quem cadastrou pelo menos um celular em Configurações › Segurança entra em
 * duas etapas: senha (ou link do email) e depois o código. Entre uma e outra,
 * o Supabase já devolveu uma sessão, mas de nível 1 (`aal1`); o código a leva
 * ao nível 2 (`aal2`). Enquanto ela está no nível 1, o AuthContext esconde a
 * sessão do resto do site: a pessoa vê só a tela do código.
 *
 * O que decide fica aqui, puro, para o teste: o nível vem do próprio token
 * (`aal`), e os celulares confirmados vêm de `session.user.factors`. Nenhuma
 * chamada de rede, porque isto roda dentro do onAuthStateChange, onde o
 * supabase-js pede que não se chame o próprio cliente.
 *
 * A exigência no SERVIDOR (só para o Superadmin) é outra peça e fica
 * desligada: docs/RUNBOOK_segundo_passo_superadmin.md.
 */
import type { Factor, Session } from '@supabase/supabase-js';

/** O nível da sessão, lido do token. null quando não dá para ler. */
export function nivelDoToken(accessToken: string | null | undefined): 'aal1' | 'aal2' | null {
  if (!accessToken) return null;
  const meio = accessToken.split('.')[1];
  if (!meio) return null;
  try {
    const base64 = meio.replace(/-/g, '+').replace(/_/g, '/');
    const completo = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const corpo = JSON.parse(atob(completo)) as { aal?: unknown };
    return corpo.aal === 'aal2' ? 'aal2' : corpo.aal === 'aal1' ? 'aal1' : null;
  } catch {
    return null;
  }
}

/** Celulares (aplicativo autenticador) já confirmados desta pessoa. */
export function celularesConfirmados(session: Session | null | undefined): Factor[] {
  const fatores = session?.user?.factors ?? [];
  return fatores.filter((f) => f.factor_type === 'totp' && f.status === 'verified');
}

/**
 * A sessão está esperando o código? Só quando a pessoa tem celular
 * confirmado e o token ainda não é de nível 2. Token ilegível conta como
 * nível 1: na dúvida, pede o código.
 */
export function esperaOCodigo(session: Session | null | undefined): boolean {
  if (!session) return false;
  if (celularesConfirmados(session).length === 0) return false;
  return nivelDoToken(session.access_token) !== 'aal2';
}

export const CODIGO_INCOMPLETO = 'O código tem 6 dígitos.';

export const CODIGO_ERRADO =
  'Código errado ou vencido. Abra o aplicativo do celular e digite o código que está aparecendo agora.';

export const CODIGO_MUITAS_TENTATIVAS = 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';

export const CODIGO_ERRO_GENERICO = 'Não deu para conferir o código agora. Tente de novo em alguns minutos.';

interface ErroDoAuth {
  message?: string;
  code?: string;
  status?: number;
}

/** Frase fixa para o erro da conferência do código. Nunca o texto do Supabase. */
export function mensagemDoErroDoCodigo(err: ErroDoAuth | null | undefined): string {
  const code = err?.code ?? '';
  const texto = err?.message ?? '';
  if (code === 'over_request_rate_limit' || code === 'too_many_requests' || err?.status === 429 || /rate limit|too many/i.test(texto)) {
    return CODIGO_MUITAS_TENTATIVAS;
  }
  if (
    code === 'mfa_verification_failed' ||
    code === 'mfa_challenge_expired' ||
    /invalid totp|verification failed|expired/i.test(texto)
  ) {
    return CODIGO_ERRADO;
  }
  return CODIGO_ERRO_GENERICO;
}

/** Só os dígitos, no máximo 6. */
export const limparCodigo = (valor: string): string => valor.replace(/\D/g, '').slice(0, 6);

export interface ConferenciaDoCodigo {
  challengeAndVerify(params: { factorId: string; code: string }): Promise<{ error: ErroDoAuth | null }>;
}

/**
 * Confere o código em cada celular confirmado, até um aceitar. A pessoa não
 * sabe (nem precisa saber) qual celular está na mão: o código só confere no
 * dele. Devolve a frase de erro do último recusado, ou null quando deu certo.
 */
export async function conferirEmAlgumCelular(
  mfa: ConferenciaDoCodigo,
  celulares: Pick<Factor, 'id'>[],
  codigo: string,
): Promise<string | null> {
  const limpo = limparCodigo(codigo);
  if (limpo.length !== 6) return CODIGO_INCOMPLETO;
  if (celulares.length === 0) return CODIGO_ERRO_GENERICO;
  let ultimoErro: ErroDoAuth | null = null;
  for (const celular of celulares) {
    const { error } = await mfa.challengeAndVerify({ factorId: celular.id, code: limpo });
    if (!error) return null;
    ultimoErro = error;
    // Excesso de tentativas vale para a pessoa toda: não adianta seguir.
    if (mensagemDoErroDoCodigo(error) === CODIGO_MUITAS_TENTATIVAS) break;
  }
  return mensagemDoErroDoCodigo(ultimoErro);
}
