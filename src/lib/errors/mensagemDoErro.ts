/**
 * A frase que a tela mostra quando o banco ou a rede recusa algo.
 *
 * Lote 3 do checkup (achado 36): os avisos genéricos mostravam "Erro na
 * Mutação" com o nome da tabela e o texto cru do servidor, em inglês. Aqui o
 * erro vira uma frase que diz o que aconteceu e o que fazer
 * (docs/GLOSSARIO_UX.md). O detalhe técnico fica só no log de quem chamou.
 */

import { comMarca } from '@/lib/marca/atual';

export type AcaoDoAviso = 'salvar' | 'excluir' | 'carregar';

/** Título do aviso, pela ação que falhou. */
export function tituloDoErro(acao: AcaoDoAviso): string {
  if (acao === 'excluir') return 'Não foi possível excluir';
  if (acao === 'carregar') return 'Não foi possível carregar';
  return 'Não foi possível salvar';
}

/** SQLSTATE de public.exigir_conta_com_acesso (migração 20261106000001). */
export const CODIGO_CONTA_SEM_ACESSO = 'CF403';

/** SQLSTATE de public.exigir_limite_do_teste (migração 20261109000001). */
export const CODIGO_LIMITE_DO_TESTE = 'CF429';

/** SQLSTATE das regras de cadastro com frase pronta (Agentes de IA, migração 20261209000001). */
export const CODIGO_REGRA_DO_CADASTRO = 'CF422';

/**
 * Exclusão que não apagou nenhuma linha. O banco não dá erro quando a regra
 * de acesso esconde a linha ou quando ela já saiu: só não apaga. Quem lança
 * este código já escreveu a frase para a pessoa (checkup C20).
 */
export const CODIGO_SEM_LINHA = 'SEM_LINHA';

interface ErroDoBanco {
  code?: unknown;
  message?: unknown;
  status?: unknown;
}

/** O que aconteceu e o que fazer, sem código, tabela nem inglês. */
export function motivoDoErro(error: unknown): string {
  const e = (error ?? {}) as ErroDoBanco;
  const code = typeof e.code === 'string' ? e.code : '';
  const message = typeof e.message === 'string' ? e.message : '';
  const status = typeof e.status === 'number' ? e.status : 0;

  // Conta sem acesso: o servidor já manda a frase certa para o cargo, com o
  // caminho do pagamento ou "fale com o responsável". Vai como veio.
  if ((code === CODIGO_CONTA_SEM_ACESSO || code === 'conta_sem_acesso') && message) {
    return message;
  }
  // Limite do teste grátis: a frase do servidor já diz o limite, o porquê e
  // que acaba no primeiro pagamento (migração 20261109000001).
  if ((code === CODIGO_LIMITE_DO_TESTE || code === 'limite_do_teste') && message) {
    return message;
  }

  // Regra de cadastro (número de outra Loja, limite de 30 páginas...): a
  // frase do servidor já diz o que fazer.
  if (code === CODIGO_REGRA_DO_CADASTRO && message) {
    return message;
  }

  // Nada foi excluído: a frase já vem pronta de quem tentou excluir.
  if (code === CODIGO_SEM_LINHA && message) {
    return message;
  }

  if (code === '42501' || status === 401 || status === 403 || /permission denied|row-level security/i.test(message)) {
    return 'Você não tem permissão para isso. Peça ao Gestor da Loja.';
  }
  if (code === '23505' || /duplicate key/i.test(message)) {
    return 'Já existe um cadastro igual a este. Confira os dados e tente de novo.';
  }
  if (code === '23503') {
    return 'Este item está ligado a outros dados e não pode ser alterado assim. Confira e tente de novo.';
  }
  if (code === '23502' || code === '22P02' || code === '22023' || code === '23514') {
    return 'Algum campo está vazio ou num formato que não vale. Confira os dados e tente de novo.';
  }
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(message)) {
    return 'Não foi possível falar com o servidor. Confira a internet e tente de novo.';
  }
  return comMarca('Tente de novo em instantes. Se continuar, fale com o suporte do ConvoFlow.');
}

/**
 * Texto que não é para a pessoa: inglês do banco, da rede, do Stripe ou da
 * biblioteca ("violates", "Failed to fetch", "Edge Function returned a non-2xx
 * status code", "Forbidden", "[object Object]"). As frases das nossas funções
 * são em pt-BR e não usam estas palavras.
 */
const PARECE_TEXTO_TECNICO =
  /\b(the|is|of|to|and|not|failed|error|invalid|denied|forbidden|unauthorized|returned|unexpected|cannot|could|does|exist|exists|violates|duplicate|null|request|function|column|relation|permission|network|timeout|aborted|undefined|object|found|missing|required|non-2xx|status code)\b|PGRST|JWT|\[object|^[A-Z][a-z]+Error\b/i;

/**
 * A frase para a tela quando o erro pode vir de uma função nossa (RPC, gatilho
 * ou função do servidor) que já escreveu o motivo em pt-BR: essa frase vai
 * como está. Texto técnico, em inglês ou da rede vira o motivoDoErro
 * (checkup T19). O texto cru continua só no log de quem chamou.
 */
export function fraseDoErro(error: unknown): string {
  const e = (error ?? {}) as ErroDoBanco;
  const code = typeof e.code === 'string' ? e.code : '';
  const message = typeof e.message === 'string' ? e.message.trim() : '';
  if (
    code === CODIGO_CONTA_SEM_ACESSO ||
    code === CODIGO_LIMITE_DO_TESTE ||
    code === CODIGO_REGRA_DO_CADASTRO ||
    code === CODIGO_SEM_LINHA
  ) {
    return motivoDoErro(error);
  }
  if (message && !PARECE_TEXTO_TECNICO.test(message)) return message;
  return motivoDoErro(error);
}
