// O que o agente sabe, num texto só. O mesmo formato de public.agente_ia_contexto
// (migração 20261209000002): o teste e a conversa de verdade leem igual.

export interface ItemDoConhecimento {
  tipo: string;
  titulo: string | null;
  conteudo: string;
}

export function juntarConhecimento(itens: ItemDoConhecimento[]): string {
  return itens
    .map((k) =>
      k.tipo === 'pergunta'
        ? `Pergunta: ${k.titulo ?? ''}\nResposta: ${k.conteudo}`
        : `${k.titulo?.trim() ? `${k.titulo.trim()}\n` : ''}${k.conteudo}`,
    )
    .join('\n\n');
}
