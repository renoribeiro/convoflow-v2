/**
 * "Pedido para parar": a mensagem em que a pessoa pede, com uma palavra só, para
 * não receber mais mensagens. A lista era copiada nos três webhooks (Evolution,
 * WAHA e Meta); agora mora aqui e os três usam a mesma. Mesmo comportamento de
 * antes: texto inteiro igual a uma das expressões, depois de minúsculas, sem
 * acento e sem pontuação. "Quero parar de receber" não é pedido (não é exato).
 *
 * Quem registra o pedido (set_contact_opt_out_by_phone) continua sendo o
 * webhook; o motor do chatbot só usa a mesma regra para não abrir bot com essa
 * mensagem e para encerrar, sem enviar nada, o bot que estiver aberto.
 */

export const PALAVRAS_PARA_PARAR: ReadonlySet<string> = new Set([
  'parar',
  'pare',
  'sair',
  'cancelar',
  'cancelar inscricao',
  'descadastrar',
  'stop',
  'unsubscribe',
  'nao quero receber',
  'remover',
]);

/** Minúsculas, sem acento, sem pontuação, sem espaço nas pontas. */
export function normalizarPedido(texto: string): string {
  return texto
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // diacríticos
    .replace(/[^\w\s]/g, '') // pontuação
    .trim();
}

/** O texto é, por inteiro, um pedido para parar? */
export function ehPedidoParaParar(texto: string | null | undefined): boolean {
  if (typeof texto !== 'string' || texto === '') return false;
  return PALAVRAS_PARA_PARAR.has(normalizarPedido(texto));
}
