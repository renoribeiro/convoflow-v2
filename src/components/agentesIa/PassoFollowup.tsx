/**
 * Passo 5, "Follow up": se o agente inscreve o cliente numa sequência de
 * follow up da Loja depois de responder. Quem inscreve é
 * public.agente_ia_inscrever; o que é conferido antes de cada mensagem está em
 * supabase/functions/_shared/ia/followup.ts. O banco confere que a sequência é
 * da Loja (gatilho ab_agentes_ia_confere).
 */
import { useEffect, useState } from 'react';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { useSequenciasDaLoja, type AgenteIa } from '@/hooks/useAgentesIa';
import { mudouFollowup } from '@/lib/agentesIa/semSalvar';
import { conferirFollowup, type DadosFollowup, type Erros } from '@/lib/agentesIa/passos';

interface Props {
  agente: AgenteIa;
  podeEditar: boolean;
  salvando: boolean;
  onSalvar: (dados: DadosFollowup) => void;
  /** Avisa o painel quando há mudança não salva (C17). */
  onAlterado?: (mudou: boolean) => void;
}

export function PassoFollowup({ agente, podeEditar, salvando, onSalvar, onAlterado }: Props) {
  const leituraSequencias = useSequenciasDaLoja(agente.tenant_id);
  const { data: sequencias = [], isLoading } = leituraSequencias;
  // Sem a lista de sequências não dá para conferir a escolha: sem Salvar.
  const falhouSequencias = falhouSemDado(leituraSequencias);
  const [ligado, setLigado] = useState(agente.followup_ligado);
  const [sequenciaId, setSequenciaId] = useState<string | null>(agente.followup_sequencia_id);
  const [erros, setErros] = useState<Erros>({});

  useEffect(() => {
    setLigado(agente.followup_ligado);
    setSequenciaId(agente.followup_sequencia_id);
  }, [agente.id, agente.followup_ligado, agente.followup_sequencia_id]);

  const mudou = podeEditar && mudouFollowup(agente, { ligado, sequenciaId });
  useEffect(() => {
    onAlterado?.(mudou);
  }, [mudou, onAlterado]);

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
            texto="Depois que o agente responde e o cliente some, as mensagens da sequência saem sozinhas. Elas param quando o cliente responde, uma pessoa atende ou ele pede para parar."
          />
        </div>
        <Switch id="followup-ligado" checked={ligado} disabled={!podeEditar} onCheckedChange={setLigado} />
      </div>

      {ligado && (
        <div className="space-y-2">
          <Label htmlFor="followup-sequencia">Sequência</Label>
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando as sequências…</p>
          ) : falhouSequencias ? (
            <ErroAoCarregar
              compacto
              oQue="as sequências de follow up da Loja"
              erro={leituraSequencias.error}
              tentando={leituraSequencias.isFetching}
              onTentarDeNovo={() => void leituraSequencias.refetch()}
            />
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

      {ligado && agente.modo_sugestao && (
        <p className="rounded-md border border-warning/40 bg-warning/15 p-3 text-sm">
          O agente está em modo sugestão, e assim ele não faz follow up. Para valer, desligue o modo sugestão em "Onde e quando".
        </p>
      )}

      {ligado && (
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>As mensagens saem das 8h às 20h, e o mesmo cliente não recebe a mesma mensagem duas vezes em 30 dias.</p>
          <p>No número da API Oficial, depois de 24 horas sem resposta do cliente só sai template aprovado pela Meta: use templates nos passos da sequência.</p>
        </div>
      )}

      {podeEditar && !(ligado && falhouSequencias) && (
        <div className="flex justify-end">
          <Button onClick={salvar} disabled={salvando}>
            Salvar
          </Button>
        </div>
      )}
    </div>
  );
}
