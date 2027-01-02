/**
 * Os logins de uma Revenda (fase F6): a equipe da Revenda, não a dos clientes.
 *
 * Dois lugares, o mesmo componente:
 *   - painel da Revenda, aba Equipe (sem `revendaId`: a Revenda do login);
 *   - Administração › Marcas, no cartão da Revenda (Superadmin, com
 *     `revendaId`), que cria o PRIMEIRO login.
 * Convidar passa pela função revenda-painel; suspender e reativar pela função
 * do banco revenda_definir_login (nunca o próprio login; convite ainda não
 * aceito não muda).
 */
import { useState } from 'react';
import { Loader2, Mail, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { StatusBadge } from '@/components/shared/StatusBadge';
import {
  dataCurta,
  mensagemDoErroDoPainel,
  useConvidarLogin,
  useDefinirLogin,
  useLoginsDaRevenda,
  type LoginDaRevenda,
} from '@/lib/revenda/painel';

const SITUACAO: Record<LoginDaRevenda['status'], { rotulo: string; tom: 'success' | 'warning' | 'neutral' }> = {
  active: { rotulo: 'Ativo', tom: 'success' },
  suspended: { rotulo: 'Suspenso', tom: 'warning' },
  pending: { rotulo: 'Convite enviado', tom: 'neutral' },
};

function ConvidarLogin(props: { revendaId?: string | null; aberta: boolean; aoFechar: () => void }) {
  const { revendaId, aberta, aoFechar } = props;
  const [email, setEmail] = useState('');
  const [nome, setNome] = useState('');
  const [sobrenome, setSobrenome] = useState('');
  const convidar = useConvidarLogin(revendaId);

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    convidar.mutate(
      { email: email.trim(), nome: nome.trim(), sobrenome: sobrenome.trim() },
      {
        onSuccess: () => {
          toast.success('Convite enviado', { description: `${email.trim()} recebe o email para criar a senha.` });
          setEmail('');
          setNome('');
          setSobrenome('');
          aoFechar();
        },
        onError: (erro) => toast.error(mensagemDoErroDoPainel(erro)),
      },
    );
  };

  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Convidar login da Revenda</DialogTitle>
          <DialogDescription>
            A pessoa recebe um email com a sua marca para criar a senha. Ela entra no painel da Revenda, nunca dentro das
            Contas dos clientes.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={enviar} className="space-y-3" aria-label="Convidar login da Revenda">
          <div className="space-y-1.5">
            <Label htmlFor="login-email">Email</Label>
            <Input id="login-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="login-nome">Nome</Label>
              <Input id="login-nome" value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="login-sobrenome">Sobrenome</Label>
              <Input id="login-sobrenome" value={sobrenome} maxLength={80} onChange={(e) => setSobrenome(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={aoFechar} disabled={convidar.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={convidar.isPending || !email.trim() || nome.trim().length < 2} className="gap-2">
              {convidar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              Enviar convite
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function LoginsDaRevenda({ revendaId }: { revendaId?: string | null }) {
  const logins = useLoginsDaRevenda(revendaId);
  const definir = useDefinirLogin();
  const [convidando, setConvidando] = useState(false);

  const mudar = (l: LoginDaRevenda, ativo: boolean) =>
    definir.mutate(
      { perfilId: l.perfilId, ativo },
      {
        onSuccess: () => toast.success(ativo ? 'Login reativado' : 'Login suspenso', {
          description: ativo ? `${l.email} volta a entrar no painel.` : `${l.email} não entra mais no painel até ser reativado.`,
        }),
        onError: (erro) => toast.error(mensagemDoErroDoPainel(erro)),
      },
    );

  return (
    <div className="space-y-3" data-testid="logins-da-revenda">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Quem entra no painel desta Revenda.</p>
        <Button type="button" size="sm" className="gap-2" onClick={() => setConvidando(true)}>
          <UserPlus className="h-4 w-4" />
          Convidar login
        </Button>
      </div>

      {logins.isLoading && <Skeleton className="h-20 w-full" />}
      {logins.isError && <p className="text-sm text-destructive">{mensagemDoErroDoPainel(logins.error)}</p>}
      {logins.data && logins.data.length === 0 && (
        <EmptyState
          compacto
          icon={<UserPlus className="h-6 w-6" />}
          title="Nenhum login ainda"
          description="Convide a primeira pessoa da Revenda. Ela cria a senha pelo email e entra no painel."
          action={{ label: 'Convidar login', onClick: () => setConvidando(true), icon: <UserPlus className="h-4 w-4" /> }}
        />
      )}
      {logins.data && logins.data.length > 0 && (
        <ul className="divide-y rounded-md border">
          {logins.data.map((l) => (
            <li key={l.perfilId} className="flex flex-wrap items-center gap-2 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {l.nome ?? l.email}
                  {l.souEu && <span className="ml-1 text-xs font-normal text-muted-foreground">(você)</span>}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {l.email}
                  {l.criadoEm ? ` · desde ${dataCurta(l.criadoEm)}` : ''}
                </p>
              </div>
              <StatusBadge status={SITUACAO[l.status].tom}>{SITUACAO[l.status].rotulo}</StatusBadge>
              {!l.souEu && l.status === 'active' && (
                <Button type="button" variant="outline" size="sm" disabled={definir.isPending} onClick={() => mudar(l, false)}>
                  Suspender
                </Button>
              )}
              {!l.souEu && l.status === 'suspended' && (
                <Button type="button" variant="outline" size="sm" disabled={definir.isPending} onClick={() => mudar(l, true)}>
                  Reativar
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConvidarLogin revendaId={revendaId} aberta={convidando} aoFechar={() => setConvidando(false)} />
    </div>
  );
}
