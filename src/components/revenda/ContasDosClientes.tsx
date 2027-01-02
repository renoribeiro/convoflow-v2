/**
 * A aba Clientes do painel da Revenda (fase F6): as Contas dos clientes, com
 * situação (ativa, suspensa pela revenda, bloqueada por atraso), quantas Lojas,
 * quando foi criada e o primeiro Gerente. Criar, editar, suspender e reativar;
 * F7: trocar o email do Gerente e reenviar o convite ainda não aceito.
 * Lê só revenda_contas e revenda_trocas_pendentes: nada de dentro da Conta.
 */
import { useState } from 'react';
import { Building2, Mail, Pencil, Plus, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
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
import { EmptyState } from '@/components/shared/EmptyState';
import { StatusBadge } from '@/components/shared/StatusBadge';
import {
  SITUACAO_DA_CONTA,
  dataCurta,
  fraseDaTroca,
  mensagemDoErroDoPainel,
  useContasDaRevenda,
  useReenviarConvite,
  useSuspenderConta,
  useTrocasPendentes,
  type ContaDoCliente,
} from '@/lib/revenda/painel';
import { EditarConta, NovaConta, TrocarEmailDoGerente } from './JanelasDaConta';

export function ContasDosClientes({ revendaId, marca }: { revendaId?: string | null; marca: string | null }) {
  const contas = useContasDaRevenda(revendaId);
  const suspender = useSuspenderConta();
  const trocas = useTrocasPendentes(revendaId);
  const reenviar = useReenviarConvite(revendaId);
  const [trocandoEmail, setTrocandoEmail] = useState<ContaDoCliente | null>(null);
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<ContaDoCliente | null>(null);
  const [confirmar, setConfirmar] = useState<{ conta: ContaDoCliente; suspender: boolean } | null>(null);
  const quem = marca ?? 'a sua empresa';

  const reenviarConvite = (c: ContaDoCliente) => {
    reenviar.mutate(c.id, {
      onSuccess: () => toast.success('Convite reenviado', { description: `O convite foi de novo para ${c.gerenteEmail ?? 'o Gerente'}, com a sua marca.` }),
      onError: (e) => toast.error(mensagemDoErroDoPainel(e)),
    });
  };

  const aplicar = () => {
    if (!confirmar) return;
    const { conta, suspender: s } = confirmar;
    suspender.mutate(
      { contaId: conta.id, suspender: s },
      {
        onSuccess: () => {
          toast.success(s ? 'Conta suspensa' : 'Conta reativada', {
            description: s
              ? `${conta.nome} vê a tela de acesso suspenso com a marca ${quem} até você reativar.`
              : `${conta.nome} volta a usar o sistema agora.`,
          });
          setConfirmar(null);
        },
        onError: (e) => {
          toast.error(mensagemDoErroDoPainel(e));
          setConfirmar(null);
        },
      },
    );
  };

  return (
    <div className="space-y-3" data-testid="contas-da-revenda">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">As Contas dos seus clientes. Você cuida delas por fora, sem entrar.</p>
        <Button type="button" size="sm" className="gap-2" onClick={() => setCriando(true)}>
          <Plus className="h-4 w-4" />
          Nova Conta
        </Button>
      </div>

      {contas.isLoading && (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}
      {contas.isError && <p className="text-sm text-destructive">{mensagemDoErroDoPainel(contas.error)}</p>}
      {contas.data && contas.data.length === 0 && (
        <EmptyState
          icon={<Building2 className="h-8 w-8" />}
          title="Nenhuma Conta de cliente ainda"
          description="Crie a primeira Conta: o Gerente do seu cliente recebe o convite com a sua marca."
          action={{ label: 'Nova Conta', onClick: () => setCriando(true), icon: <Plus className="h-4 w-4" /> }}
        />
      )}
      {contas.data && contas.data.length > 0 && (
        <ul className="divide-y rounded-md border" aria-label="Contas dos clientes">
          {contas.data.map((c) => {
            const s = SITUACAO_DA_CONTA[c.situacao];
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 p-3" data-testid="conta-do-cliente">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate text-sm font-medium">{c.nome}</p>
                  <p className="text-xs text-muted-foreground">
                    {c.lojas === 1 ? '1 Loja' : `${c.lojas} Lojas`}
                    {c.criadaEm ? ` · criada em ${dataCurta(c.criadaEm)}` : ''}
                  </p>
                  {c.gerenteEmail && (
                    <p className="truncate text-xs text-muted-foreground">
                      Gerente: {c.gerenteEmail}
                      {c.gerenteStatus === 'pending' ? ' (convite ainda não aceito)' : ''}
                    </p>
                  )}
                  {(trocas.data ?? []).filter((t) => t.contaId === c.id).slice(0, 1).map((t) => (
                    <p key={t.contaId} className="text-xs text-muted-foreground" data-testid="troca-pendente">
                      {fraseDaTroca(t)}
                    </p>
                  ))}
                </div>
                <span title={s.explica}>
                  <StatusBadge status={s.tom}>{s.rotulo}</StatusBadge>
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => setEditando(c)}>
                    <Pencil className="h-3.5 w-3.5" />
                    Editar
                  </Button>
                  {c.gerenteEmail && (
                    <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => setTrocandoEmail(c)}>
                      <Mail className="h-3.5 w-3.5" />
                      Trocar email do Gerente
                    </Button>
                  )}
                  {c.gerenteStatus === 'pending' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1"
                      disabled={reenviar.isPending}
                      onClick={() => reenviarConvite(c)}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Reenviar convite
                    </Button>
                  )}
                  {c.situacao === 'suspensa' ? (
                    <Button type="button" variant="outline" size="sm" onClick={() => setConfirmar({ conta: c, suspender: false })}>
                      Reativar
                    </Button>
                  ) : (
                    <Button type="button" variant="outline" size="sm" onClick={() => setConfirmar({ conta: c, suspender: true })}>
                      Suspender
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <NovaConta revendaId={revendaId} aberta={criando} aoFechar={() => setCriando(false)} />
      <EditarConta conta={editando} aoFechar={() => setEditando(null)} />
      <TrocarEmailDoGerente conta={trocandoEmail} revendaId={revendaId} aoFechar={() => setTrocandoEmail(null)} />

      <AlertDialog open={!!confirmar} onOpenChange={(v) => !v && !suspender.isPending && setConfirmar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmar?.suspender ? 'Suspender esta Conta?' : 'Reativar esta Conta?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmar?.suspender
                ? `${confirmar.conta.nome} e todas as Lojas dela param na hora: quem entrar vê "Conta suspensa" com a marca ${quem} e o seu suporte. Nada é apagado e as mensagens dos clientes dela continuam chegando.`
                : `${confirmar?.conta.nome ?? ''} e todas as Lojas dela voltam a funcionar agora.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={suspender.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                aplicar();
              }}
              disabled={suspender.isPending}
            >
              {confirmar?.suspender ? 'Suspender' : 'Reativar'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
