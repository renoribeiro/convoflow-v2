/**
 * Janela "Domínios" de uma marca (Administração › Marcas, Revenda F2).
 *
 * Incluir, conferir e remover passam pela edge function `dominio-da-marca`,
 * que fala com a API do Vercel; o navegador só LÊ `marca_dominios` (o
 * superadmin, policy da migração 20261127000002, e desde a F6 a própria
 * Revenda, só os domínios da marca dela, pelo painel /revenda). Enquanto a janela está
 * aberta, ela confere sozinha a cada 30 segundos o que ainda não está pronto;
 * fechada, o cron do banco confere a cada 10 minutos.
 */
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, ExternalLink, Globe, Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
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
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { EmptyState } from '@/components/shared/EmptyState';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { supabase } from '@/integrations/supabase/client';
import { mensagemDaEdgeFunction } from '@/lib/edgeFunctionError';
import { logger } from '@/lib/logger';
import { normalizarDominio, pareceDominioRaiz, problemaDoDominio } from '@/lib/marca/dominio';
import {
  COR_DA_SITUACAO,
  EXPLICACAO_DA_SITUACAO,
  ROTULO_DA_SITUACAO,
  precisaConferir,
  situacaoSegura,
  type DominioDaMarca,
  type RegistroDoDominio,
} from '@/lib/marca/situacaoDoDominio';

const FUNCAO = 'dominio-da-marca';
const INTERVALO_MS = 30_000;
const COLUNAS =
  'dominio, marca_id, situacao, motivo, registros, no_vercel, no_login, dns_ok_em, pronto_em, conferido_em, criado_em';

interface Props {
  marca: { id: string; nome: string };
  aberta: boolean;
  aoFechar: () => void;
}

const chaveDosDominios = (marcaId: string) => ['marca-dominios', marcaId] as const;

async function chamar(corpo: Record<string, unknown>, quandoFalha: string) {
  const { data, error } = await supabase.functions.invoke(FUNCAO, { body: corpo });
  if (error) throw new Error(await mensagemDaEdgeFunction(error, quandoFalha, { soDoServidor: true }));
  return data as { dominio?: DominioDaMarca };
}

function quando(iso: string | null): string {
  if (!iso) return 'ainda não conferido';
  return `conferido em ${new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`;
}

function BotaoCopiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="h-8 w-8 shrink-0"
      aria-label={rotulo}
      title={rotulo}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 1500);
        } catch {
          toast.error('Não foi possível copiar', { description: 'Selecione o texto e copie à mão.' });
        }
      }}
    >
      {copiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
    </Button>
  );
}

function Campo({ rotulo, valor, copiar }: { rotulo: string; valor: string; copiar?: string }) {
  return (
    <div className="flex items-start gap-2">
      <span className="w-12 shrink-0 pt-1.5 text-xs text-muted-foreground">{rotulo}</span>
      <code className="min-w-0 flex-1 break-all rounded bg-muted px-2 py-1.5 font-mono text-xs">{valor}</code>
      {copiar && <BotaoCopiar texto={valor} rotulo={copiar} />}
    </div>
  );
}

function Registro({ r }: { r: RegistroDoDominio }) {
  return (
    <li className="space-y-1.5 rounded-md border border-border p-3" data-testid={`registro-${r.tipo}`}>
      <Campo rotulo="Tipo" valor={r.tipo} />
      <Campo rotulo="Nome" valor={r.nome} copiar={`Copiar o nome do registro ${r.tipo}`} />
      {r.nome !== '@' && r.nome !== r.nome_completo && (
        <p className="pl-14 text-xs text-muted-foreground">Se o painel pedir o nome inteiro: {r.nome_completo}</p>
      )}
      <Campo rotulo="Valor" valor={r.valor} copiar={`Copiar o valor do registro ${r.tipo}`} />
      <p className="pl-14 text-xs text-muted-foreground">{r.para_que}</p>
    </li>
  );
}

function CartaoDoDominio(props: {
  d: DominioDaMarca;
  conferindo: boolean;
  removendo: boolean;
  aoConferir: () => void;
  aoRemover: () => void;
}) {
  const { d, conferindo, removendo, aoConferir, aoRemover } = props;
  const situacao = situacaoSegura(d.situacao);
  const registros = Array.isArray(d.registros) ? d.registros : [];
  return (
    <li className="space-y-3 rounded-lg border border-border p-4" data-testid={`dominio-${d.dominio}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="break-all font-medium">{d.dominio}</span>
        <StatusBadge status={COR_DA_SITUACAO[situacao]}>{ROTULO_DA_SITUACAO[situacao]}</StatusBadge>
        <span className="text-xs text-muted-foreground">{quando(d.conferido_em)}</span>
      </div>
      <p className="text-sm">{EXPLICACAO_DA_SITUACAO[situacao]}</p>
      {d.motivo && <p className={situacao === 'erro' ? 'text-sm text-destructive' : 'text-sm text-muted-foreground'}>{d.motivo}</p>}

      {situacao !== 'pronto' && registros.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Crie no DNS do domínio (no painel de onde ele foi registrado):</p>
          <ul className="space-y-2">
            {registros.map((r) => (
              <Registro key={`${r.tipo}-${r.nome}-${r.valor}`} r={r} />
            ))}
          </ul>
        </div>
      )}

      {situacao === 'pronto' && !d.no_login && (
        <p className="rounded-md border border-warning/30 bg-warning/10 p-2 text-xs text-foreground">
          Falta um passo do responsável técnico: incluir este domínio na lista de endereços do login. Até lá, links de
          convite e de nova senha abrem no endereço padrão.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" disabled={conferindo || removendo} onClick={aoConferir}>
          {conferindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Conferir
        </Button>
        {situacao === 'pronto' && (
          <Button asChild type="button" size="sm" variant="ghost">
            <a href={`https://${d.dominio}`} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" />
              Abrir
            </a>
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" className="text-destructive" disabled={removendo} onClick={aoRemover}>
          {removendo ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          Remover
        </Button>
      </div>
    </li>
  );
}

export function DominiosDaMarca({ marca, aberta, aoFechar }: Props) {
  const qc = useQueryClient();
  const [novo, setNovo] = useState('');
  const [tentou, setTentou] = useState(false);
  const [paraRemover, setParaRemover] = useState<string | null>(null);
  const [conferindo, setConferindo] = useState<string | null>(null);

  const dominios = useQuery({
    queryKey: chaveDosDominios(marca.id),
    enabled: aberta,
    queryFn: async (): Promise<DominioDaMarca[]> => {
      const { data, error } = await supabase
        .from('marca_dominios' as never)
        .select(COLUNAS)
        .eq('marca_id', marca.id)
        .order('criado_em');
      if (error) throw error;
      return (data ?? []) as unknown as DominioDaMarca[];
    },
  });

  const atualizar = (d?: DominioDaMarca) => {
    if (d) {
      qc.setQueryData<DominioDaMarca[]>(chaveDosDominios(marca.id), (lista) => {
        const outros = (lista ?? []).filter((x) => x.dominio !== d.dominio);
        return [...outros, d].sort((a, b) => a.criado_em.localeCompare(b.criado_em));
      });
    }
    void qc.invalidateQueries({ queryKey: chaveDosDominios(marca.id) });
    void qc.invalidateQueries({ queryKey: ['revendas'] });
  };

  const adicionar = useMutation({
    mutationFn: (dominio: string) =>
      chamar({ acao: 'adicionar', marca_id: marca.id, dominio }, 'Não foi possível incluir o domínio. Tente de novo.'),
    onSuccess: (r) => {
      toast.success('Domínio incluído', { description: 'Agora crie os registros de DNS mostrados no cartão dele.' });
      setNovo('');
      setTentou(false);
      atualizar(r.dominio);
    },
    onError: (erro: Error) => {
      logger.warn('Incluir domínio falhou');
      toast.error(erro.message);
    },
  });

  const conferir = async (dominio: string, silencioso = false) => {
    setConferindo(dominio);
    try {
      const r = await chamar({ acao: 'conferir', dominio }, 'Não foi possível conferir agora. Tente de novo em alguns minutos.');
      atualizar(r.dominio);
      if (!silencioso && r.dominio) {
        const s = situacaoSegura(r.dominio.situacao);
        toast.message(`${dominio}: ${ROTULO_DA_SITUACAO[s]}`);
      }
    } catch (erro) {
      if (!silencioso) toast.error((erro as Error).message);
    } finally {
      setConferindo(null);
    }
  };

  const remover = useMutation({
    mutationFn: (dominio: string) =>
      chamar({ acao: 'remover', dominio }, 'Não foi possível remover. Nada foi apagado; tente de novo.'),
    onSuccess: (_r, dominio) => {
      toast.success('Domínio removido', { description: `${dominio} saiu da marca e do Vercel.` });
      qc.setQueryData<DominioDaMarca[]>(chaveDosDominios(marca.id), (lista) => (lista ?? []).filter((x) => x.dominio !== dominio));
      atualizar();
    },
    onError: (erro: Error) => toast.error(erro.message),
  });

  // Conferência automática: só com a janela aberta, um domínio de cada vez.
  const ocupado = useRef(false);
  const conferirAgora = useRef(conferir);
  conferirAgora.current = conferir;
  const pendentes = (dominios.data ?? []).filter(precisaConferir).map((d) => d.dominio);
  const chavePendentes = pendentes.join(',');
  useEffect(() => {
    if (!aberta || !chavePendentes) return;
    const id = window.setInterval(async () => {
      if (ocupado.current || document.hidden) return;
      ocupado.current = true;
      try {
        for (const d of chavePendentes.split(',')) await conferirAgora.current(d, true);
      } finally {
        ocupado.current = false;
      }
    }, INTERVALO_MS);
    return () => window.clearInterval(id);
  }, [aberta, chavePendentes]);

  const normalizado = normalizarDominio(novo);
  const problema = normalizado ? problemaDoDominio(normalizado) : 'Escreva o domínio.';
  const raiz = normalizado && !problema && pareceDominioRaiz(normalizado);

  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Domínios de {marca.nome}</DialogTitle>
          <DialogDescription>
            O endereço pelo qual os clientes desta Revenda entram no sistema com a marca dela.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-1 rounded-md border border-info/30 bg-info/10 p-3 text-sm" data-testid="recomendacao-subdominio">
            <p className="font-medium">Use um subdomínio, como app.suaempresa.com.br</p>
            <p className="text-muted-foreground">
              O site da Revenda continua no endereço de sempre e basta criar um registro (CNAME) no DNS. O domínio
              principal (suaempresa.com.br) também funciona, mas tira o site atual do ar naquele endereço.
            </p>
          </div>

          <form
            className="space-y-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              setTentou(true);
              if (!problema) adicionar.mutate(normalizado);
            }}
          >
            <div className="flex items-center gap-1.5">
              <Label htmlFor="novo-dominio">Novo domínio</Label>
              <DicaDoCampo
                rotulo="Novo domínio"
                texto="Sem https e sem barra. O sistema inclui no Vercel e mostra os registros de DNS. Um domínio serve a uma marca só."
              />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                id="novo-dominio"
                value={novo}
                placeholder="app.suaempresa.com.br"
                autoComplete="off"
                onChange={(e) => setNovo(e.target.value)}
              />
              <Button type="submit" disabled={adicionar.isPending}>
                {adicionar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Adicionar
              </Button>
            </div>
            {tentou && problema && <p className="text-xs text-destructive">{problema}</p>}
            {raiz && (
              <p className="text-xs text-warning" data-testid="aviso-dominio-raiz">
                Este parece o domínio principal. Prefira um subdomínio, como app.{normalizado}.
              </p>
            )}
          </form>

          {dominios.isLoading && <Skeleton className="h-32" />}
          {dominios.isError && (
            <p className="text-sm text-destructive">Não foi possível carregar os domínios. Feche e abra de novo.</p>
          )}
          {dominios.data && dominios.data.length === 0 && (
            <EmptyState
              compacto
              icon={<Globe className="h-6 w-6" />}
              title="Nenhum domínio ainda"
              description="Sem domínio, os clientes desta Revenda veem a marca padrão."
            />
          )}
          {dominios.data && dominios.data.length > 0 && (
            <ul className="space-y-3">
              {dominios.data.map((d) => (
                <CartaoDoDominio
                  key={d.dominio}
                  d={d}
                  conferindo={conferindo === d.dominio}
                  removendo={remover.isPending && remover.variables === d.dominio}
                  aoConferir={() => void conferir(d.dominio)}
                  aoRemover={() => setParaRemover(d.dominio)}
                />
              ))}
            </ul>
          )}

          {pendentes.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Esta janela confere sozinha a cada 30 segundos enquanto estiver aberta. Fechada, o sistema confere a cada
              10 minutos.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={aoFechar}>
            Fechar
          </Button>
        </DialogFooter>

        <AlertDialog open={!!paraRemover} onOpenChange={(v) => !v && setParaRemover(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remover {paraRemover}?</AlertDialogTitle>
              <AlertDialogDescription>
                O domínio sai desta marca e do Vercel. Quem abrir por ele deixa de ver o sistema. Os registros de DNS
                ficam no painel do domínio até a Revenda apagar.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => {
                  if (paraRemover) remover.mutate(paraRemover);
                  setParaRemover(null);
                }}
              >
                Remover
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  );
}
