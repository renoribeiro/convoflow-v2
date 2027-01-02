/**
 * Passo 6, "Testar e ligar": a conversa de teste (função agente-ia-teste, o
 * mesmo motor da conversa de verdade, sem cliente nenhum), o que falta para
 * ligar e o botão Ligar. Quem decide se liga é o banco (agente_ia_ligar).
 */
import { comMarca } from '@/lib/marca/atual';
import { useState } from 'react';
import { Bot, Loader2, Power, RotateCcw, Send, ShieldCheck, TriangleAlert, UserRound } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { cn } from '@/lib/utils';
import { useGravarAgentes, useSituacaoDoAgente, useTestarAgente, type AgenteIa, type FalaDoTeste } from '@/hooks/useAgentesIa';
import { IA_NAO_CONFIGURADA, IA_NAO_CONFIGURADA_DETALHE, fraseDoBloqueio, impedeOTeste } from '@/lib/agentesIa/passos';
import { REGRAS_FIXAS } from '@/lib/agentesIa/regrasDeSeguranca';

interface Fala extends FalaDoTeste {
  /** A resposta que o agente não daria: ele passaria a conversa para a equipe. */
  passou?: string;
}

interface Props {
  agente: AgenteIa;
  podeEditar: boolean;
}

export function PassoTestar({ agente, podeEditar }: Props) {
  const situacao = useSituacaoDoAgente(agente.id);
  const testar = useTestarAgente(agente.id);
  const { ligar } = useGravarAgentes(agente.tenant_id);
  const [falas, setFalas] = useState<Fala[]>([]);
  const [texto, setTexto] = useState('');

  const bloqueios = situacao.data?.bloqueios ?? [];
  const semIA = bloqueios.includes('ia_nao_configurada');
  const faltam = bloqueios.filter((b) => b !== 'ia_nao_configurada');
  const carregou = !!situacao.data;
  const podeTestar = podeEditar && carregou && !impedeOTeste(bloqueios);
  const ligado = agente.ligado;

  const enviar = () => {
    const t = texto.trim();
    if (!t || testar.isPending || !podeTestar) return;
    const antes = falas;
    const conversa: Fala[] = [...falas, { de: 'cliente', texto: t }];
    setFalas(conversa);
    setTexto('');
    testar.mutate(
      conversa.map(({ de, texto: x }) => ({ de, texto: x })),
      {
        onSuccess: (r) =>
          setFalas([
            ...conversa,
            r.acao === 'passar'
              ? { de: 'agente', texto: r.texto, passou: r.detalhe ? `${r.frase}. ${r.detalhe}` : `${r.frase}.` }
              : { de: 'agente', texto: r.texto },
          ]),
        // Falhou: a pergunta volta para o campo, para tentar de novo.
        onError: () => {
          setFalas(antes);
          setTexto(t);
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      {semIA && (
        <Alert data-testid="ia-nao-configurada">
          <Bot className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>{IA_NAO_CONFIGURADA}</AlertTitle>
          <AlertDescription>{comMarca(IA_NAO_CONFIGURADA_DETALHE)}</AlertDescription>
        </Alert>
      )}

      {situacao.isError && (
        <p className="text-sm text-destructive">Não foi possível ver a situação do agente. Feche o painel e abra de novo.</p>
      )}

      <section className="rounded-md border" aria-label="Conversa de teste">
        <div className="flex items-center justify-between gap-2 border-b p-3 text-sm font-medium">
          <span>Conversa de teste com {agente.nome}</span>
          {falas.length > 0 && (
            <Button variant="ghost" size="sm" disabled={testar.isPending} onClick={() => setFalas([])}>
              <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />
              Começar de novo
            </Button>
          )}
        </div>
        {falas.length === 0 ? (
          <div className="flex min-h-40 items-center justify-center p-6 text-center text-sm text-muted-foreground">
            Aqui você conversa com o agente como se fosse um cliente, sem nada chegar aos clientes de verdade.
          </div>
        ) : (
          <ol className="max-h-96 space-y-3 overflow-y-auto p-3" aria-live="polite" data-testid="falas-do-teste">
            {falas.map((f, i) => (
              <li key={i} className={cn('flex flex-col gap-1', f.de === 'cliente' ? 'items-end' : 'items-start')}>
                <span className="text-xs text-muted-foreground">{f.de === 'cliente' ? 'Você, como cliente' : agente.nome}</span>
                <p
                  className={cn(
                    'max-w-[85%] whitespace-pre-wrap break-words rounded-md border px-3 py-2 text-sm',
                    f.de === 'cliente' ? 'bg-muted' : 'bg-card',
                  )}
                >
                  {f.texto}
                </p>
                {f.passou && (
                  <p className="flex max-w-[85%] items-start gap-1 text-xs text-warning">
                    <UserRound className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Aqui ele passa a conversa para a equipe. {f.passou}</span>
                  </p>
                )}
              </li>
            ))}
            {testar.isPending && (
              <li className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {agente.nome} está escrevendo…
              </li>
            )}
          </ol>
        )}
        <form
          className="flex gap-2 border-t p-3"
          onSubmit={(e) => {
            e.preventDefault();
            enviar();
          }}
        >
          <Input
            value={texto}
            maxLength={1000}
            disabled={!podeTestar}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Mensagem de teste"
            placeholder="Escreva como se fosse um cliente"
          />
          <Button type="submit" disabled={!podeTestar || !texto.trim() || testar.isPending} aria-label="Enviar mensagem de teste">
            <Send className="h-4 w-4" aria-hidden="true" />
          </Button>
        </form>
      </section>

      <section className="space-y-2" aria-labelledby="titulo-regras">
        <h3 id="titulo-regras" className="flex items-center gap-2 text-sm font-medium">
          <ShieldCheck className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          Regras que todo Agente de IA segue, sempre
        </h3>
        <ul className="list-disc space-y-1 pl-6 text-sm text-muted-foreground">
          {REGRAS_FIXAS.map((r) => (
            <li key={r.chave}>{r.titulo}</li>
          ))}
        </ul>
      </section>

      {faltam.length > 0 && (
        <section className="space-y-2 rounded-md border border-warning/40 bg-warning/10 p-3" aria-labelledby="titulo-falta" data-testid="falta-para-ligar">
          <h3 id="titulo-falta" className="flex items-center gap-2 text-sm font-medium">
            <TriangleAlert className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            {ligado ? 'O agente está ligado, mas não responde porque:' : 'O que falta para ligar'}
          </h3>
          <ul className="list-disc space-y-1 pl-6 text-sm">
            {faltam.map((b) => (
              <li key={b}>{fraseDoBloqueio(b)}</li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
        <div className="space-y-1 text-sm">
          <div className="flex items-center gap-2">
            Situação: {ligado ? <StatusBadge status="success">Ligado</StatusBadge> : <StatusBadge status="neutral">Desligado</StatusBadge>}
          </div>
          <p className="text-muted-foreground">
            {agente.modo_sugestao
              ? 'Em modo sugestão: ele escreve em Conversas e a equipe envia.'
              : 'Sem modo sugestão: ele responde o cliente sozinho.'}
          </p>
        </div>
        {podeEditar && (
          <Button
            data-testid="botao-ligar"
            variant={ligado ? 'outline' : 'default'}
            disabled={ligar.isPending || (!ligado && (!carregou || bloqueios.length > 0))}
            onClick={() => ligar.mutate({ id: agente.id, ligado: !ligado })}
          >
            {ligar.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Power className="mr-2 h-4 w-4" aria-hidden="true" />}
            {ligado ? 'Desligar' : 'Ligar'}
          </Button>
        )}
      </div>
    </div>
  );
}
