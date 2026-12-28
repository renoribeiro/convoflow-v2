// Os fios da busca por trechos (busca.ts): as funções do banco que só o
// servidor chama. `rpc` lança quando o banco recusa.
import { MODELO_DA_BUSCA } from '../agentes-ia.ts';
import type { ProvedorDeIA } from './chamar-ia.ts';
import type { DependenciasDaBusca, ItemParaPreparar, TrechoAchado } from './busca.ts';

export function ligarBusca(
  rpc: <T>(nome: string, args: Record<string, unknown>) => Promise<T>,
  de: { loja: string; agente: string; conversa: string | null; provedor: ProvedorDeIA | null },
): DependenciasDaBusca {
  const quem = { p_loja: de.loja, p_agente: de.agente };
  return {
    provedor: de.provedor,
    aPreparar: async (limite) => (await rpc<ItemParaPreparar[] | null>('agente_ia_a_indexar', { ...quem, p_limite: limite })) ?? [],
    gravar: async (item, versao, trechos) => {
      await rpc('agente_ia_trechos_gravar', { p_item: item, p_versao: versao, p_trechos: trechos, p_modelo: MODELO_DA_BUSCA });
    },
    buscar: async (texto, vetor, limite) =>
      (await rpc<TrechoAchado[] | null>('agente_ia_buscar', { ...quem, p_texto: texto, p_vetor: vetor, p_limite: limite })) ?? [],
    registrarGasto: async (tokens, custoUsd, fonte) => {
      await rpc('agente_ia_registrar_gasto', {
        ...quem,
        p_conversa: de.conversa,
        p_tipo: 'busca',
        p_modelo: MODELO_DA_BUSCA,
        p_entrada: tokens,
        p_saida: 0,
        p_usd: custoUsd,
        p_modelo_pedido: MODELO_DA_BUSCA,
        p_fonte: fonte,
      });
    },
  };
}
