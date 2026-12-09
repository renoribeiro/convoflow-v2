/**
 * Passo 5, "Follow up": se o agente inscreve o cliente numa sequência de
 * follow up da Loja. Fica salvo e não vale ainda. O banco confere que
 * a sequência é da Loja (gatilho ab_agentes_ia_confere).
 */
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { useSequenciasDaLoja, type AgenteIa } from '@/hooks/useAgentesIa';
import { conferirFollowup, type DadosFollowup, type Erros } from '@/lib/agentesIa/passos';

interface Props {
  agente: AgenteIa;
  podeEditar: boolean;
  salvando: boolean;
  onSalvar: (dados: DadosFollowup) => void;
}

export function PassoFollowup({ agente, podeEditar, salvando, onSalvar }: Props) {
  const { data: sequencias = [], isLoading } = useSequenciasDaLoja(agente.tenant_id);
  const [ligado, setLigado] = useState(agente.followup_ligado);
  const [sequenciaId, setSequenciaId] = useState<string | null>(agente.followup_sequencia_id);
  const [erros, setErros] = useState<Erros>({});

  useEffect(() => {
    setLigado(agente.followup_ligado);
    setSequenciaId(agente.followup_sequencia_id);
  }, [agente.id, agente.followup_ligado, agente.followup_sequencia_id]);

  const salvar = () => {
    const r = conferirFollowup({ ligado, sequenciaId });
    if (!r.ok) {
      setErros(r.erros);
      return;
    }
    setErros({});
    onSalvar(r.dados);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 rounded-md border p-3">
        <div className="flex items-center gap-1">
          <Label htmlFor="followup-ligado" className="font-normal">
            Inscrever o cliente numa sequência de follow up
          </Label>
          <DicaDoCampo
            rotulo="Follow up do agente"
            texto="O cliente que o agente atender entra na sequência escolhida e recebe as mensagens dela. Ainda não funciona: por enquanto fica só salvo."
          />
        </div>
        <Switch id="followup-ligado" checked={ligado} disabled={!podeEditar} onCheckedChange={setLigado} />
      </div>

      {ligado && (
        <div className="space-y-2">
          <Label htmlFor="followup-sequencia">Sequência</Label>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando as sequências…</p>
          ) : sequencias.length === 0 ? (
            <p className="text-sm text-muted-foreground">A Loja ainda não tem sequência de follow up. Crie uma na tela Follow ups.</p>
          ) : (
            <Select value={sequenciaId ?? undefined} onValueChange={setSequenciaId} disabled={!podeEditar}>
              <SelectTrigger id="followup-sequencia" className="md:w-96">
                <SelectValue placeholder="Escolha a sequência" />
              </SelectTrigger>
              <SelectContent>
                {sequencias.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.is_active ? s.name : `${s.name} (pausada)`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {erros.sequenciaId && <p className="text-sm text-destructive">{erros.sequenciaId}</p>}
        </div>
      )}

      <p className="text-sm text-muted-foreground">Fica salvo. O agente ainda não inscreve ninguém sozinho: o ConvoFlow avisa quando começar a valer.</p>

      {podeEditar && (
        <div className="flex justify-end">
          <Button onClick={salvar} disabled={salvando}>
            Salvar
          </Button>
        </div>
      )}
    </div>
  );
}
