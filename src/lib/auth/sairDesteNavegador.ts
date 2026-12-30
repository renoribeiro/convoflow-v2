import { CHAVE_DA_SESSAO } from '@/lib/auth/chaveDaSessao';

/**
 * "Sair" sem internet (decisão do dono de 29/12/2026: sair ao menos deste
 * navegador).
 *
 * O supabase-js 2.x pede ao servidor para encerrar a sessão antes de apagá-la
 * do navegador, inclusive com `scope: 'local'` (auth-js `_signOut` chama
 * `admin.signOut` em todos os escopos e, com erro de rede, devolve o erro e
 * mantém a sessão). Então, quando o pedido falha, a sessão é tirada daqui à
 * mão: as chaves do supabase-js no localStorage. A página abre do zero no
 * login logo depois, e com isso nada da sessão fica na memória.
 *
 * O que fica: a sessão continua valendo no servidor e nos outros aparelhos
 * até a pessoa entrar e sair de novo com internet (o "Sair" normal encerra a
 * sessão em todos os aparelhos).
 */
export const SAIDA_SEM_REDE = 'sem-rede';
export const ENDERECO_DEPOIS_DE_SAIR_SEM_REDE = `/auth?saida=${SAIDA_SEM_REDE}`;

export const AVISO_SAIDA_SEM_REDE =
  'Você saiu deste navegador. Como estava sem internet, os outros aparelhos em que você entrou continuam conectados. Quando a internet voltar, entre e clique em Sair de novo para sair também deles.';

/** Tira deste navegador a sessão que o supabase-js guardou. */
export function apagarSessaoDesteNavegador(armazenamento: Pick<Storage, 'removeItem'> | null = null): void {
  try {
    const alvo = armazenamento ?? window.localStorage;
    for (const chave of [CHAVE_DA_SESSAO, `${CHAVE_DA_SESSAO}-code-verifier`, `${CHAVE_DA_SESSAO}-user`]) {
      alvo.removeItem(chave);
    }
  } catch {
    // Sem localStorage: não havia sessão guardada aqui.
  }
}
