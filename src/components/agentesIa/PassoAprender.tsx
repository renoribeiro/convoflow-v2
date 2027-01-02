/**
 * Passo 3, "Aprender com a equipe": escolher quem ensina, estudar as conversas
 * (função agente-ia-estudo), revisar e aprovar. Nada entra no agente sem a
 * aprovação, e o rascunho da IA não fica gravado em lugar nenhum: ele vive no
 * painel (PainelDoAgente), para não se perder ao trocar de passo.
 *
 * As regras (períodos, mínimo, limites) moram em src/lib/agentesIa/aprender.ts;
 * quem decide o que cada um pode é o banco.
 */
import { comMarca } from '@/lib/marca/atual';
import { useState } from 'react';
import { Bot, GraduationCap, Info, Loader2, Pencil, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react';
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
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { useAprendizado, useAprovarEstudo, useEquipeDoAgente, useEstudar, useSituacaoDoAgente, type AgenteIa } from '@/hooks/useAgentesIa';
import { fraseDoBloqueio, IA_NAO_CONFIGURADA } from '@/lib/agentesIa/passos';
import {
  AUTORIA_DESDE,
  AVISO_AO_ATENDENTE,
  CAMPOS_DO_JEITO,
  erroDoAprendizado,
  LETRAS_DA_PERGUNTA,
  LETRAS_DA_RESPOSTA,
  LETRAS_DO_CAMPO,
  MINIMO_DE_CONVERSAS,
  MINIMO_DE_MENSAGENS,
  PERIODOS,
  rotuloDoPeriodo,
  temMaterial,
  type Aprendizado,
  type Periodo,
} from '@/lib/agentesIa/aprender';

/** O que está sendo revisado: um estudo novo, ou o que já foi aprovado. */
export interface RascunhoDoEstudo {
  estudoId: string;
  aprendizado: Aprendizado;
  /** Perguntas que a limpeza tirou. null = correção do que já estava aprovado. */
  deFora: number | null;
}

interface Props {
  agente: AgenteIa;
  podeEditar: boolean;
  rascunho: RascunhoDoEstudo | null;
  onRascunho: (r: RascunhoDoEstudo | null) => void;
}

const plural = (n: number, um: string, varios: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

export function PassoAprender({ agente, podeEditar, rascunho, onRascunho }: Props) {
  const aprendizado = useAprendizado(agente.id, podeEditar);
  const [estudarDeNovo, setEstudarDeNovo] = useState(false);

  if (!podeEditar) {
    return <p className="text-sm text-muted-foreground">Só o Gerente e o Gestor da Loja ensinam o agente com as conversas da equipe.</p>;
  }
  if (rascunho) {
    return (
      <Revisao
        agenteId={agente.id}
        rascunho={rascunho}
        onMudar={onRascunho}
        onSair={() => {
          onRascunho(null);
          setEstudarDeNovo(false);
        }}
      />
    );
  }
  if (aprendizado.isLoading) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (aprendizado.isError) {
    return <p className="text-sm text-destructive">Não foi possível ver o que o agente já aprendeu. Feche o painel e abra de novo.</p>;
  }
  if (aprendizado.data && !estudarDeNovo) {
    const salvo = aprendizado.data;
    return (
      <Aprendido
        agente={agente}
        estudoId={salvo.estudoId}
        aprendizado={salvo.aprendizado}
        onCorrigir={() => onRascunho({ ...salvo, deFora: null })}
        onEstudarDeNovo={() => setEstudarDeNovo(true)}
      />
    );
  }
  return <Formulario agente={agente} onEstudado={onRascunho} onVoltar={aprendizado.data ? () => setEstudarDeNovo(false) : undefined} />;
}

// ------------------------------------------------------------ escolher e estudar

function Formulario({ agente, onEstudado, onVoltar }: { agente: AgenteIa; onEstudado: (r: RascunhoDoEstudo) => void; onVoltar?: () => void }) {
  const [meses, setMeses] = useState<Periodo>(3);
  const [pessoaId, setPessoaId] = useState('');
  const [avisei, setAvisei] = useState(false);
  const equipe = useEquipeDoAgente(agente.id, meses);
  const situacao = useSituacaoDoAgente(agente.id);
  const estudar = useEstudar(agente.id, (r) => onEstudado({ estudoId: r.estudo_id, aprendizado: r.resultado, deFora: r.de_fora }));

  const pessoas = equipe.data ?? [];
  const pessoa = pessoas.find((p) => p.id === pessoaId);
  // Para aprender o jeito não precisa de número escolhido nem de conhecimento.
  const bloqueios = (situacao.data?.bloqueios ?? []).filter((b) => b !== 'sem_numero' && b !== 'sem_conhecimento');
  const semIA = bloqueios.includes('ia_nao_configurada');
  const outros = bloqueios.filter((b) => b !== 'ia_nao_configurada');
  const suficiente = !!pessoa && temMaterial(pessoa);
  const pode = suficiente && avisei && !!situacao.data && bloqueios.length === 0 && !estudar.isPending && !equipe.isFetching;

  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Ele aprende só o jeito: preços e regras continuam vindo do passo "O que ele sabe". Nada vale antes de você revisar e aprovar.
      </p>

      {semIA && (
        <Alert data-testid="ia-nao-configurada">
          <Bot className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>{IA_NAO_CONFIGURADA}</AlertTitle>
          <AlertDescription>{comMarca('O estudo funciona quando o ConvoFlow ligar a IA. Você já pode ver quanta conversa existe.')}</AlertDescription>
        </Alert>
      )}
      {situacao.isError && (
        <p className="text-sm text-destructive">Não foi possível ver a situação do agente. Feche o painel e abra de novo.</p>
      )}

      <div className="grid items-end gap-4 md:grid-cols-2">
        <div className="space-y-1">
          <div className="flex items-center gap-1">
            <Label htmlFor="aprender-pessoa">Quem vai ensinar</Label>
            <DicaDoCampo
              rotulo="Quem vai ensinar"
              texto="Escolha quem atende do jeito que você quer que o agente atenda. Só contam as conversas desta pessoa nesta Loja."
            />
          </div>
          <Select
            value={pessoaId}
            disabled={estudar.isPending || pessoas.length === 0}
            onValueChange={(v) => {
              setPessoaId(v);
              // O aviso é desta pessoa: trocou, confirma de novo.
              setAvisei(false);
            }}
          >
            <SelectTrigger id="aprender-pessoa">
              <SelectValue placeholder={equipe.isLoading ? 'Carregando a equipe…' : 'Escolha a pessoa'} />
            </SelectTrigger>
            <SelectContent>
              {pessoas.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="aprender-periodo">Período</Label>
          <Select value={String(meses)} disabled={estudar.isPending} onValueChange={(v) => setMeses(Number(v) as Periodo)}>
            <SelectTrigger id="aprender-periodo">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIODOS.map((p) => (
                <SelectItem key={p} value={String(p)}>
                  {rotuloDoPeriodo(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {equipe.isError && <p className="text-sm text-destructive">Não foi possível ver a equipe da Loja. Feche o painel e abra de novo.</p>}
      {equipe.data && pessoas.length === 0 && (
        <p className="text-sm text-muted-foreground">Ninguém atende nesta Loja ainda. Convide a equipe na tela Equipe.</p>
      )}

      {pessoa && (
        <div className="space-y-2 rounded-md border p-3 text-sm" data-testid="material-da-pessoa" aria-live="polite">
          <p>
            {pessoa.nome} tem{' '}
            <span className="font-medium">
              {plural(pessoa.conversas, 'conversa', 'conversas')} e {plural(pessoa.mensagens, 'mensagem escrita', 'mensagens escritas')}
            </span>{' '}
            neste período.
          </p>
          {!suficiente && (
            <p className="flex items-start gap-2 text-warning" data-testid="pouco-material">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Ainda é pouco para aprender: são precisas pelo menos {MINIMO_DE_CONVERSAS} conversas e {MINIMO_DE_MENSAGENS} mensagens.
                Escolha um período maior ou outra pessoa.
              </span>
            </p>
          )}
          <p className="text-muted-foreground">
            {comMarca('O ConvoFlow')} registra quem escreveu cada mensagem desde {AUTORIA_DESDE}. O que veio antes, e o que saiu pelo celular, não entra
            na conta.
          </p>
        </div>
      )}

      <Label htmlFor="aprender-aviso" className="flex cursor-pointer items-start gap-3 rounded-md border p-3 font-normal leading-normal">
        <Checkbox
          id="aprender-aviso"
          className="mt-0.5"
          checked={avisei}
          disabled={!pessoa || estudar.isPending}
          onCheckedChange={(v) => setAvisei(v === true)}
        />
        <span>{AVISO_AO_ATENDENTE}</span>
      </Label>

      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          Antes do estudo saem nomes, telefones, emails, CPF, CNPJ, endereços e valores. As conversas não ficam guardadas: só o que você
          aprovar.
        </span>
      </p>

      {outros.length > 0 && (
        <ul className="list-disc space-y-1 rounded-md border border-warning/40 bg-warning/10 p-3 pl-8 text-sm" data-testid="falta-para-estudar">
          {outros.map((b) => (
            <li key={b}>{fraseDoBloqueio(b)}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          data-testid="botao-estudar"
          disabled={!pode}
          onClick={() => estudar.mutate({ atendenteId: pessoaId, meses })}
        >
          {estudar.isPending ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <GraduationCap className="mr-2 h-4 w-4" aria-hidden="true" />
          )}
          {estudar.isPending ? 'Estudando…' : 'Estudar as conversas'}
        </Button>
        {onVoltar && (
          <Button variant="outline" disabled={estudar.isPending} onClick={onVoltar}>
            Cancelar
          </Button>
        )}
        <p className="text-sm text-muted-foreground">
          {estudar.isPending ? 'Pode levar até 2 minutos. Não feche o painel.' : 'Cada estudo entra no uso de IA da Loja.'}
        </p>
      </div>
    </div>
  );
}

// -------------------------------------------------------------- revisar e aprovar

function Revisao({
  agenteId,
  rascunho,
  onMudar,
  onSair,
}: {
  agenteId: string;
  rascunho: RascunhoDoEstudo;
  onMudar: (r: RascunhoDoEstudo) => void;
  onSair: () => void;
}) {
  const aprovar = useAprovarEstudo(agenteId);
  const [erro, setErro] = useState<string | null>(null);
  const { aprendizado, deFora } = rascunho;
  const correcao = deFora === null;

  const mudar = (parte: Partial<Aprendizado>) => {
    setErro(null);
    onMudar({ ...rascunho, aprendizado: { ...aprendizado, ...parte } });
  };
  const mudarPergunta = (i: number, parte: Partial<Aprendizado['perguntas'][number]>) =>
    mudar({ perguntas: aprendizado.perguntas.map((p, j) => (j === i ? { ...p, ...parte } : p)) });

  const confirmar = () => {
    const problema = erroDoAprendizado(aprendizado);
    setErro(problema);
    if (!problema) aprovar.mutate({ estudoId: rascunho.estudoId, aprendizado }, { onSuccess: onSair });
  };

  return (
    <div className="space-y-6" data-testid="revisao-do-estudo">
      {!correcao && (
        <Alert>
          <Info className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>Confira antes de ensinar</AlertTitle>
          <AlertDescription>
            O agente ainda não aprendeu nada: só aprende o que você aprovar. Se fechar o painel sem aprovar, este estudo se perde.
            {deFora > 0 &&
              ` ${plural(deFora, 'pergunta ficou', 'perguntas ficaram')} de fora por falar de preço, prazo, pagamento ou dado pessoal: ensine esses assuntos em "O que ele sabe".`}
          </AlertDescription>
        </Alert>
      )}

      <section className="space-y-4" aria-labelledby="titulo-jeito">
        <h4 id="titulo-jeito" className="text-sm font-medium">
          O jeito de falar
        </h4>
        <div className="grid gap-4 md:grid-cols-2">
          {CAMPOS_DO_JEITO.map((c) => (
            <div key={c.chave} className="space-y-1">
              <Label htmlFor={`jeito-${c.chave}`}>{c.rotulo}</Label>
              <Textarea
                id={`jeito-${c.chave}`}
                rows={3}
                maxLength={LETRAS_DO_CAMPO}
                value={aprendizado[c.chave]}
                disabled={aprovar.isPending}
                onChange={(e) => mudar({ [c.chave]: e.target.value })}
              />
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="titulo-perguntas">
        <div>
          <h4 id="titulo-perguntas" className="text-sm font-medium">
            Perguntas que os clientes mais fazem
          </h4>
          <p className="text-sm text-muted-foreground">
            Servem de exemplo de como responder. Se uma delas for uma regra da Loja, escreva também em "O que ele sabe".
          </p>
        </div>
        {aprendizado.perguntas.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma pergunta ficou na lista.</p>}
        <ol className="space-y-3">
          {aprendizado.perguntas.map((p, i) => (
            <li key={i} className="space-y-2 rounded-md border p-3" data-testid="pergunta-aprendida">
              <div className="flex items-center gap-2">
                <Input
                  aria-label={`Pergunta ${i + 1}`}
                  maxLength={LETRAS_DA_PERGUNTA}
                  value={p.pergunta}
                  disabled={aprovar.isPending}
                  onChange={(e) => mudarPergunta(i, { pergunta: e.target.value })}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remover a pergunta ${i + 1}`}
                  disabled={aprovar.isPending}
                  onClick={() => mudar({ perguntas: aprendizado.perguntas.filter((_, j) => j !== i) })}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
              <Textarea
                aria-label={`Resposta ${i + 1}`}
                rows={2}
                maxLength={LETRAS_DA_RESPOSTA}
                value={p.resposta}
                disabled={aprovar.isPending}
                onChange={(e) => mudarPergunta(i, { resposta: e.target.value })}
              />
            </li>
          ))}
        </ol>
      </section>

      {erro && (
        <p className="text-sm text-destructive" role="alert">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button disabled={aprovar.isPending} onClick={confirmar}>
          {aprovar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
          {correcao ? 'Salvar a correção' : 'Aprovar e ensinar ao agente'}
        </Button>
        <Button variant="outline" disabled={aprovar.isPending} onClick={onSair}>
          {correcao ? 'Cancelar' : 'Descartar'}
        </Button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ o que já aprendeu

function Aprendido({
  agente,
  estudoId,
  aprendizado,
  onCorrigir,
  onEstudarDeNovo,
}: {
  agente: AgenteIa;
  estudoId: string;
  aprendizado: Aprendizado;
  onCorrigir: () => void;
  onEstudarDeNovo: () => void;
}) {
  const aprovar = useAprovarEstudo(agente.id);
  const [confirmar, setConfirmar] = useState(false);

  return (
    <div className="space-y-6" data-testid="o-que-aprendeu">
      <dl className="grid gap-4 md:grid-cols-2">
        {CAMPOS_DO_JEITO.filter((c) => aprendizado[c.chave]).map((c) => (
          <div key={c.chave} className="rounded-md border p-3">
            <dt className="text-sm font-medium">{c.rotulo}</dt>
            <dd className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{aprendizado[c.chave]}</dd>
          </div>
        ))}
      </dl>
      {aprendizado.perguntas.length > 0 && (
        <section className="space-y-2" aria-labelledby="titulo-exemplos">
          <h4 id="titulo-exemplos" className="text-sm font-medium">
            Exemplos de resposta
          </h4>
          <ul className="space-y-2">
            {aprendizado.perguntas.map((p, i) => (
              <li key={i} className="break-words rounded-md border p-3 text-sm">
                <p className="font-medium">{p.pergunta}</p>
                <p className="whitespace-pre-wrap text-muted-foreground">{p.resposta}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onCorrigir}>
          <Pencil className="mr-2 h-4 w-4" aria-hidden="true" />
          Corrigir
        </Button>
        <Button variant="outline" onClick={onEstudarDeNovo}>
          <GraduationCap className="mr-2 h-4 w-4" aria-hidden="true" />
          Estudar de novo
        </Button>
        <Button variant="ghost" className="text-destructive" disabled={aprovar.isPending} onClick={() => setConfirmar(true)}>
          <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
          Apagar o que aprendeu
        </Button>
      </div>

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar o que {agente.nome} aprendeu?</AlertDialogTitle>
            <AlertDialogDescription>
              O agente volta a falar só pelo jeito escolhido no passo "Quem é". Não dá para desfazer: para voltar, estude as conversas de
              novo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => aprovar.mutate({ estudoId, aprendizado: null })}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
