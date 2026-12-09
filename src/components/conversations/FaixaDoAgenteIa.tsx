/**
 * O Agente de IA dentro da conversa, logo acima do campo de mensagem: a
 * sugestão dele (Enviar, Editar, Descartar), por que ele passou a conversa
 * para a equipe, o resumo, e o botão "Pausar agente nesta conversa".
 *
 * Só desenha. Quem lê e grava é useAgenteNaConversa; quem envia é o ChatWindow.
 */
import { BrainCircuit, Pause, Pencil, Play, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { EstadoDoAgente, SugestaoDoAgente } from '@/hooks/useAgenteNaConversa';
import { fraseDoMotivo } from '@/lib/agentesIa/motivos';

interface Props {
  estado: EstadoDoAgente | null;
  sugestao: SugestaoDoAgente | null;
  ocupado: boolean;
  /** Por que não dá para enviar agora (número desconectado, 24 horas). */
  semEnvio?: string | null;
  onEnviar: () => void;
  onEditar: () => void;
  onDescartar: () => void;
  onPausar: (parar: boolean) => void;
}

export function FaixaDoAgenteIa({ estado, sugestao, ocupado, semEnvio, onEnviar, onEditar, onDescartar, onPausar }: Props) {
  const pausado = estado?.pausado === true;
  const comPessoa = estado?.estado === 'com_pessoa';
  const parado = pausado || comPessoa;
  const situacao = pausado
    ? 'Agente de IA pausado nesta conversa'
    : comPessoa
      ? estado?.motivo === 'pessoa_escreveu'
        ? 'A equipe está atendendo. O Agente de IA parou'
        : 'O Agente de IA passou a conversa para a equipe'
      : 'Agente de IA atendendo';

  return (
    <section aria-label="Agente de IA" className="flex-shrink-0 space-y-2 border-t border-border bg-muted/40 px-3 py-2" data-testid="faixa-do-agente">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-2 text-xs font-medium">
          <BrainCircuit className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{situacao}</span>
        </p>
        <Button type="button" size="sm" variant="outline" disabled={ocupado} onClick={() => onPausar(!parado)}>
          {parado ? <Play className="mr-2 h-3 w-3" aria-hidden="true" /> : <Pause className="mr-2 h-3 w-3" aria-hidden="true" />}
          {parado ? 'Retomar agente' : 'Pausar agente nesta conversa'}
        </Button>
      </div>

      {comPessoa && estado?.motivo !== 'pessoa_escreveu' && (
        <div className="max-h-32 overflow-y-auto text-xs text-muted-foreground" data-testid="passagem-do-agente">
          <p>
            <span className="font-medium text-foreground">Motivo:</span> {fraseDoMotivo(estado?.motivo)}.
          </p>
          {estado?.resumo && (
            <p className="whitespace-pre-wrap break-words">
              <span className="font-medium text-foreground">Resumo:</span> {estado.resumo}
            </p>
          )}
        </div>
      )}

      {sugestao && (
        <div className="rounded-md border border-accent/30 bg-accent/10 p-2" data-testid="sugestao-do-agente">
          <p className="text-xs font-medium text-accent">
            {sugestao.tipo === 'passagem' ? 'Mensagem sugerida para avisar o cliente' : 'Resposta sugerida'}
          </p>
          <p className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words text-sm">{sugestao.texto}</p>
          {semEnvio && <p className="mt-1 text-xs text-muted-foreground">{semEnvio}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={ocupado || !!semEnvio} onClick={onEnviar}>
              <Send className="mr-2 h-3 w-3" aria-hidden="true" />
              Enviar
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={ocupado || !!semEnvio} onClick={onEditar}>
              <Pencil className="mr-2 h-3 w-3" aria-hidden="true" />
              Editar
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={onDescartar}>
              <X className="mr-2 h-3 w-3" aria-hidden="true" />
              Descartar
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
