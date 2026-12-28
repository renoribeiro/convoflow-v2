/** O cartão de um Agente de IA na página: nome, Ligado ou Desligado, números. */
import { BrainCircuit, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { StatusBadge } from '@/components/shared/StatusBadge';
import type { AgenteIa, NumeroDaLoja } from '@/hooks/useAgentesIa';
import { rotuloDaFuncao, textoDosNumeros } from '@/lib/agentesIa/passos';

interface Props {
  agente: AgenteIa;
  numeros: NumeroDaLoja[];
  /** Os números da Loja não carregaram: o cartão diz isso, não "nenhum número". */
  numerosFalharam?: boolean;
  podeEditar: boolean;
  onAbrir: () => void;
}

export function CartaoDoAgente({ agente, numeros, numerosFalharam = false, podeEditar, onAbrir }: Props) {
  const nomes = (agente.instancias ?? [])
    .map((id) => numeros.find((n) => n.id === id))
    .filter((n): n is NumeroDaLoja => !!n)
    .map((n) => n.name);

  return (
    <Card data-testid="cartao-do-agente">
      <CardContent className="flex h-full flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <BrainCircuit className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div className="min-w-0">
              <p className="truncate font-semibold">{agente.nome}</p>
              <p className="text-sm text-muted-foreground">{rotuloDaFuncao(agente.funcao)}</p>
            </div>
          </div>
          {agente.ligado ? <StatusBadge status="success">Ligado</StatusBadge> : <StatusBadge status="neutral">Desligado</StatusBadge>}
        </div>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Smartphone className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate">{numerosFalharam ? 'Não foi possível carregar os números.' : textoDosNumeros(nomes)}</span>
        </p>
        <div className="mt-auto">
          <Button variant="outline" className="w-full" onClick={onAbrir} aria-label={`${podeEditar ? 'Editar' : 'Ver'} o agente ${agente.nome}`}>
            {podeEditar ? 'Editar' : 'Ver'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
