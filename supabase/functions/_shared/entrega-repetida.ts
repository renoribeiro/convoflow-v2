/**
 * Entrega repetida de uma mensagem que chega (Evolution, WAHA): o provedor
 * manda o mesmo evento duas vezes (retentativa, dois endereços inscritos). A
 * tabela `messages` tem um índice único global em `evolution_message_id`
 * (idx_messages_evolution_message_id_unique, onde o id existe; o WAHA grava o
 * id dele na mesma coluna). A segunda entrega falha na gravação com 23505 por
 * esse índice, e é só isso que vale como "já tratei esta": nunca o texto.
 *
 * Regra: é entrega repetida só quando (1) a mensagem TEM id do provedor e
 * (2) o erro é 23505 DESSE índice. Sem id, outro erro ou outro índice único:
 * segue o caminho de sempre. Mensagem de texto igual com id diferente não é
 * repetida, é outra mensagem.
 */

const INDICE_DO_ID = 'idx_messages_evolution_message_id_unique';

export function ehEntregaRepetida(
  erro: unknown,
  idDoProvedor: string | null | undefined,
): boolean {
  if (typeof idDoProvedor !== 'string' || idDoProvedor.trim() === '') return false;
  if (!erro || typeof erro !== 'object') return false;
  const e = erro as { code?: unknown; message?: unknown; details?: unknown };
  const texto = `${typeof e.message === 'string' ? e.message : ''} ${typeof e.details === 'string' ? e.details : ''}`;
  const doNossoIndice = texto.includes(INDICE_DO_ID) || /\(evolution_message_id\)/.test(texto);
  const ehUnica = e.code === '23505' || /duplicate key value violates unique constraint/i.test(texto);
  return ehUnica && doNossoIndice;
}
