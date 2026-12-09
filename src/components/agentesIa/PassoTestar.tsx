/**
 * Passo 6, "Testar e ligar". Fase 1: nenhuma IA foi escolhida, então a
 * conversa de teste e o botão Ligar ficam desligados, com a frase
 * "A IA ainda não foi escolhida". Quando houver provedor, o teste chama a
 * porta única do servidor (supabase/functions/_shared/ia/chamar-ia.ts).
 */
import { Bot, Power, Send, ShieldCheck } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { IA_AINDA_NAO_ESCOLHIDA, IA_AINDA_NAO_ESCOLHIDA_DETALHE } from '@/lib/agentesIa/passos';
import { REGRAS_FIXAS } from '@/lib/agentesIa/regrasDeSeguranca';

export function PassoTestar({ nome }: { nome: string }) {
  return (
    <div className="space-y-6">
      <Alert data-testid="ia-nao-escolhida">
        <Bot className="h-4 w-4" aria-hidden="true" />
        <AlertTitle>{IA_AINDA_NAO_ESCOLHIDA}</AlertTitle>
        <AlertDescription>{IA_AINDA_NAO_ESCOLHIDA_DETALHE}</AlertDescription>
      </Alert>

      <section className="rounded-md border" aria-label="Conversa de teste">
        <div className="border-b p-3 text-sm font-medium">Conversa de teste com {nome}</div>
        <div className="flex min-h-40 items-center justify-center p-6 text-center text-sm text-muted-foreground">
          Aqui você vai conversar com o agente como se fosse um cliente, sem nada chegar aos clientes de verdade.
        </div>
        <div className="flex gap-2 border-t p-3">
          <Input disabled aria-label="Mensagem de teste" placeholder="Escreva como se fosse um cliente" />
          <Button disabled aria-label="Enviar mensagem de teste">
            <Send className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </section>

      <section className="space-y-2" aria-labelledby="titulo-regras">
        <h3 id="titulo-regras" className="flex items-center gap-2 text-sm font-medium">
          <ShieldCheck className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          Regras que todo Agente de IA segue, sempre
        </h3>
        <ul className="list-disc space-y-1 pl-6 text-sm text-muted-foreground">
          {REGRAS_FIXAS.map((r) => (
            <li key={r.chave}>{r.titulo}</li>
          ))}
        </ul>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
        <div className="flex items-center gap-2 text-sm">
          Situação: <StatusBadge status="neutral">Desligado</StatusBadge>
        </div>
        <Button disabled aria-disabled="true" data-testid="botao-ligar">
          <Power className="mr-2 h-4 w-4" aria-hidden="true" />
          Ligar
        </Button>
      </div>
    </div>
  );
}
