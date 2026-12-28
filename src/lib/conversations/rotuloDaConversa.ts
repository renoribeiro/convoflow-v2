/**
 * O que o leitor de tela fala sobre um item da lista de Conversas, no botão
 * "abrir" de cada item: quem é, quantas não lidas e a última mensagem. Curto,
 * porque a pessoa passa por muitos itens.
 */
export interface DadosDoRotulo {
  contact_name?: string | null;
  unread_count?: number | null;
  last_message?: string | null;
  is_group?: boolean | null;
}

const MAX_MENSAGEM = 80;

export function rotuloDaConversa(c: DadosDoRotulo, opcoes: { selecionada?: boolean } = {}): string {
  const nome = (c.contact_name ?? '').trim() || 'Contato sem nome';
  const partes = [c.is_group ? `Grupo ${nome}` : nome];
  const naoLidas = c.unread_count ?? 0;
  if (naoLidas > 0) partes.push(naoLidas === 1 ? '1 mensagem não lida' : `${naoLidas} mensagens não lidas`);
  const ultima = (c.last_message ?? '').replace(/\s+/g, ' ').trim();
  if (ultima) {
    const curta = ultima.length > MAX_MENSAGEM ? `${ultima.slice(0, MAX_MENSAGEM - 1).trimEnd()}…` : ultima;
    partes.push(`última mensagem: ${curta}`);
  }
  if (opcoes.selecionada) partes.push('aberta agora');
  return partes.join(', ');
}
