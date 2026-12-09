/**
 * Liga a faixa do Agente de IA ao banco, dentro do chat. Loja sem Agentes de
 * IA: não desenha nada e não consulta nada (useAgenteNaConversa).
 */
import { useState } from 'react';
import { toast } from 'sonner';
import { decidirSugestao, useAgenteNaConversa, type SugestaoDoAgente } from '@/hooks/useAgenteNaConversa';
import { motivoDoErro } from '@/lib/errors/mensagemDoErro';
import { FaixaDoAgenteIa } from './FaixaDoAgenteIa';

interface Props {
  conversationId: string;
  /** A Loja da conversa. */
  tenantId: string;
  /** O número por onde a resposta sai. */
  instanceId: string | null;
  /** Por que não dá para enviar agora; null = dá. */
  semEnvio: string | null;
  /** A sugestão que já está no campo, sendo editada. */
  emEdicao: string | null;
  /** Manda o texto da sugestão, já marcada como enviada. */
  onEnviar: (sugestao: SugestaoDoAgente) => Promise<void>;
  /** Põe o texto no campo, para a pessoa mudar antes de enviar. */
  onEditar: (sugestao: SugestaoDoAgente) => void;
}

export function AgenteIaNaConversa({ conversationId, tenantId, instanceId, semEnvio, emEdicao, onEnviar, onEditar }: Props) {
  const { visivel, estado, sugestao, pausar, atualizar } = useAgenteNaConversa({ conversationId, tenantId, instanceId });
  const [ocupado, setOcupado] = useState(false);
  if (!visivel) return null;

  const decidir = async (decisao: 'enviada' | 'descartada') => {
    if (!sugestao || ocupado) return;
    setOcupado(true);
    try {
      if (!(await decidirSugestao(sugestao.id, decisao))) {
        toast.info('Esta sugestão não vale mais: alguém já respondeu ou o cliente mandou outra mensagem.');
      } else if (decisao === 'enviada') {
        await onEnviar(sugestao);
      }
    } catch (e) {
      toast.error(decisao === 'enviada' ? 'A sugestão não foi enviada' : 'Não foi possível descartar', { description: motivoDoErro(e) });
    } finally {
      setOcupado(false);
      atualizar();
    }
  };

  return (
    <FaixaDoAgenteIa
      estado={estado}
      sugestao={sugestao && sugestao.id !== emEdicao ? sugestao : null}
      ocupado={ocupado || pausar.isPending}
      semEnvio={semEnvio}
      onEnviar={() => void decidir('enviada')}
      onEditar={() => sugestao && onEditar(sugestao)}
      onDescartar={() => void decidir('descartada')}
      onPausar={(parar) => pausar.mutate(parar)}
    />
  );
}
