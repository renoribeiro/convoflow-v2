/**
 * O painel de passos de um Agente de IA, na própria página (sem tela nova).
 * Os passos vêm de src/lib/agentesIa/passos.ts; cada um salva sozinho. Só o
 * passo 1 abre antes do agente existir.
 *
 * Quem não pode mudar (Atendente) vê tudo, com os campos travados e sem
 * botões de salvar. O banco recusa de qualquer jeito.
 */
import { useState } from 'react';
import { ArrowLeft, ArrowRight, GraduationCap, Trash2, X } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { FeatureHelp } from '@/components/shared/FeatureHelp';
import { cn } from '@/lib/utils';
import { useGravarAgentes, type AgenteIa } from '@/hooks/useAgentesIa';
import { passo, PASSOS, passoAnterior, passoLiberado, proximoPasso, type ChaveDoPasso } from '@/lib/agentesIa/passos';
import { PassoQuem } from './PassoQuem';
import { PassoSabe } from './PassoSabe';
import { PassoOnde } from './PassoOnde';
import { PassoFollowup } from './PassoFollowup';
import { PassoTestar } from './PassoTestar';

interface Props {
  tenantId: string;
  nomeDaLoja: string;
  /** null = criando um agente novo. */
  agente: AgenteIa | null;
  podeEditar: boolean;
  onFechar: () => void;
  onCriado: (agente: AgenteIa) => void;
}

export function PainelDoAgente({ tenantId, nomeDaLoja, agente, podeEditar, onFechar, onCriado }: Props) {
  const [atual, setAtual] = useState<ChaveDoPasso>('quem');
  const [confirmarApagar, setConfirmarApagar] = useState(false);
  const { criar, salvarQuem, salvarOnde, salvarFollowup, apagar } = useGravarAgentes(tenantId);
  const salvo = !!agente;
  const info = passo(atual);
  const anterior = passoAnterior(atual);
  const proximo = proximoPasso(atual);

  return (
    <Card data-testid="painel-do-agente">
      <CardHeader className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold">{agente ? agente.nome : 'Novo Agente de IA'}</h2>
            <p className="text-sm text-muted-foreground">
              {podeEditar ? 'Cada passo salva sozinho. Você pode voltar e mudar quando quiser.' : 'Você pode ver, mas só o Gestor da Loja muda.'}
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Fechar o painel do agente" onClick={onFechar}>
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <nav aria-label="Passos do agente">
          <ol className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            {PASSOS.map((p) => {
              const liberado = passoLiberado(p.chave, salvo);
              const ativo = p.chave === atual;
              return (
                <li key={p.chave}>
                  <button
                    type="button"
                    disabled={!liberado}
                    aria-current={ativo ? 'step' : undefined}
                    onClick={() => setAtual(p.chave)}
                    className={cn(
                      'flex h-full w-full items-start gap-2 rounded-md border p-2 text-left text-sm transition-colors',
                      ativo ? 'border-primary bg-primary/10' : 'hover:bg-muted',
                      !liberado && 'cursor-not-allowed opacity-50',
                    )}
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium">{p.numero}</span>
                    <span className="min-w-0">
                      <span className="block font-medium">{p.titulo}</span>
                      {p.emBreve && (
                        <Badge variant="secondary" className="mt-1">
                          Em breve
                        </Badge>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {!salvo && <p className="mt-2 text-xs text-muted-foreground">Os outros passos abrem depois que o agente for criado no passo 1.</p>}
        </nav>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="flex items-start gap-2 border-b pb-3">
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold">
              {info.numero}. {info.titulo}
            </h3>
            <p className="text-sm text-muted-foreground">{info.descricao}</p>
          </div>
          <FeatureHelp helpKey={info.helpKey} />
        </div>

        {atual === 'quem' && (
          <PassoQuem
            agente={agente}
            podeEditar={podeEditar}
            salvando={criar.isPending || salvarQuem.isPending}
            onSalvar={(dados) => {
              if (agente) {
                salvarQuem.mutate({ id: agente.id, dados });
                return;
              }
              criar.mutate(dados, {
                onSuccess: (novo) => {
                  onCriado(novo);
                  setAtual('sabe');
                },
              });
            }}
          />
        )}
        {atual === 'sabe' && agente && <PassoSabe agenteId={agente.id} tenantId={tenantId} podeEditar={podeEditar} />}
        {atual === 'aprender' && (
          <div className="flex flex-col items-center gap-2 rounded-md border border-dashed p-8 text-center" data-testid="passo-em-breve">
            <GraduationCap className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <Badge variant="secondary">Em breve</Badge>
            <p className="max-w-md text-sm text-muted-foreground">
              O agente vai poder aprender com as conversas que a sua equipe já teve: o jeito de responder e as dúvidas que mais
              aparecem. Ainda não está pronto.
            </p>
          </div>
        )}
        {atual === 'onde' && agente && (
          <PassoOnde
            agente={agente}
            nomeDaLoja={nomeDaLoja}
            podeEditar={podeEditar}
            salvando={salvarOnde.isPending}
            onSalvar={(dados) => salvarOnde.mutate({ id: agente.id, dados })}
          />
        )}
        {atual === 'followup' && agente && (
          <PassoFollowup
            agente={agente}
            podeEditar={podeEditar}
            salvando={salvarFollowup.isPending}
            onSalvar={(dados) => salvarFollowup.mutate({ id: agente.id, dados })}
          />
        )}
        {atual === 'testar' && agente && <PassoTestar agente={agente} podeEditar={podeEditar} />}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
          <div>
            {agente && podeEditar && (
              <Button variant="ghost" className="text-destructive" onClick={() => setConfirmarApagar(true)}>
                <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                Apagar agente
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            {anterior && (
              <Button variant="outline" onClick={() => setAtual(anterior)}>
                <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />
                Voltar
              </Button>
            )}
            {proximo && (
              <Button variant="outline" disabled={!passoLiberado(proximo, salvo)} onClick={() => setAtual(proximo)}>
                Próximo
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
      </CardContent>

      <AlertDialog open={confirmarApagar} onOpenChange={setConfirmarApagar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar o agente {agente?.nome}?</AlertDialogTitle>
            <AlertDialogDescription>
              Tudo o que ele sabe vai junto, inclusive os arquivos enviados. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!agente) return;
                apagar.mutate(agente.id, { onSuccess: onFechar });
              }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
