/**
 * Passo 1, "Quem é": nome, trabalho e jeito de falar do Agente de IA. É o
 * único passo que abre antes do agente existir: salvar aqui cria o agente
 * (desligado) e libera os outros passos.
 */
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { mudouQuem } from '@/lib/agentesIa/semSalvar';
import { FUNCOES, TONS, conferirQuem, type DadosQuem, type Erros, type Funcao, type Tom } from '@/lib/agentesIa/passos';
import type { AgenteIa } from '@/hooks/useAgentesIa';

interface Props {
  agente: AgenteIa | null;
  podeEditar: boolean;
  salvando: boolean;
  onSalvar: (dados: DadosQuem) => void;
  /** Avisa o painel quando há mudança não salva (C17). */
  onAlterado?: (mudou: boolean) => void;
}

export function PassoQuem({ agente, podeEditar, salvando, onSalvar, onAlterado }: Props) {
  const [nome, setNome] = useState(agente?.nome ?? '');
  const [funcao, setFuncao] = useState<Funcao | ''>((agente?.funcao as Funcao) ?? '');
  const [tom, setTom] = useState<Tom | ''>((agente?.tom as Tom) ?? 'amigavel');
  const [erros, setErros] = useState<Erros>({});

  useEffect(() => {
    setNome(agente?.nome ?? '');
    setFuncao((agente?.funcao as Funcao) ?? '');
    setTom((agente?.tom as Tom) ?? 'amigavel');
  }, [agente?.id, agente?.nome, agente?.funcao, agente?.tom]);

  const mudou = podeEditar && mudouQuem(agente, { nome, funcao, tom });
  useEffect(() => {
    onAlterado?.(mudou);
  }, [mudou, onAlterado]);

  const salvar = () => {
    const r = conferirQuem({ nome, funcao, tom });
    if (!r.ok) {
      setErros(r.erros);
      return;
    }
    setErros({});
    onSalvar(r.dados);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <div className="flex items-center gap-1">
          <Label htmlFor="agente-nome">Nome do agente</Label>
          <DicaDoCampo
            rotulo="Nome do agente"
            texto="É o nome que o cliente vê quando o agente se apresenta como assistente virtual da Loja."
          />
        </div>
        <Input
          id="agente-nome"
          value={nome}
          maxLength={60}
          disabled={!podeEditar}
          placeholder="Ex.: Ana"
          onChange={(e) => setNome(e.target.value)}
          aria-invalid={!!erros.nome}
        />
        {erros.nome && <p className="text-sm text-destructive">{erros.nome}</p>}
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Trabalho dele</legend>
        <RadioGroup
          value={funcao}
          onValueChange={(v) => setFuncao(v as Funcao)}
          disabled={!podeEditar}
          className="grid gap-3 md:grid-cols-3"
          aria-label="Trabalho do agente"
        >
          {FUNCOES.map((f) => (
            <Label
              key={f.valor}
              htmlFor={`funcao-${f.valor}`}
              className="flex cursor-pointer items-start gap-3 rounded-md border p-3 font-normal has-[[data-state=checked]]:border-primary"
            >
              <RadioGroupItem id={`funcao-${f.valor}`} value={f.valor} className="mt-1" />
              <span>
                <span className="block font-medium">{f.rotulo}</span>
                <span className="block text-sm text-muted-foreground">{f.descricao}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        {erros.funcao && <p className="text-sm text-destructive">{erros.funcao}</p>}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Jeito de falar</legend>
        <RadioGroup
          value={tom}
          onValueChange={(v) => setTom(v as Tom)}
          disabled={!podeEditar}
          className="grid gap-3 md:grid-cols-3"
          aria-label="Jeito de falar do agente"
        >
          {TONS.map((t) => (
            <Label
              key={t.valor}
              htmlFor={`tom-${t.valor}`}
              className="flex cursor-pointer items-start gap-3 rounded-md border p-3 font-normal has-[[data-state=checked]]:border-primary"
            >
              <RadioGroupItem id={`tom-${t.valor}`} value={t.valor} className="mt-1" />
              <span>
                <span className="block font-medium">{t.rotulo}</span>
                <span className="block text-sm italic text-muted-foreground">“{t.exemplo}”</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        {erros.tom && <p className="text-sm text-destructive">{erros.tom}</p>}
      </fieldset>

      {podeEditar && (
        <div className="flex justify-end">
          <Button onClick={salvar} disabled={salvando}>
            {agente ? 'Salvar' : 'Criar agente'}
          </Button>
        </div>
      )}
    </div>
  );
}
