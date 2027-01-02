/**
 * As janelas do painel da Revenda (fase F6) para as Contas dos clientes:
 *   NovaConta    passo 1: nome da Conta e o primeiro Gerente; passo 2: os
 *                dados fiscais (o mesmo formulário da nota). "Criar Conta e
 *                enviar convite" chama a função revenda-painel: a Conta nasce
 *                sem assinatura e sem teste, e o Gerente recebe o convite com
 *                a marca da Revenda.
 *   EditarConta  nome e dados fiscais (revenda_editar_conta).
 *   TrocarEmailDoGerente  (F7) o email do Gerente. Convite ainda não aceito:
 *                o convite vai para o email novo. Gerente que já entrou: a
 *                troca só vale com a confirmação no email novo E a do Gerente
 *                de hoje (a Revenda nunca entra na Conta por aqui).
 * Nada aqui mostra dado de dentro da Conta.
 */
import { useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { DadosFiscaisForm } from '@/components/billing/DadosFiscaisForm';
import { FORMULARIO_VAZIO } from '@/lib/billing/dadosFiscais';
import { emailValido } from '@/lib/billing/dadosFiscais';
import {
  mensagemDoErroDoPainel,
  useCriarConta,
  useDadosDaConta,
  useEditarConta,
  useTrocarEmailDoGerente,
  type ContaDoCliente,
} from '@/lib/revenda/painel';

export function NovaConta(props: { revendaId?: string | null; aberta: boolean; aoFechar: () => void }) {
  const { revendaId, aberta, aoFechar } = props;
  const [passo, setPasso] = useState<1 | 2>(1);
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [gNome, setGNome] = useState('');
  const [gSobrenome, setGSobrenome] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const criar = useCriarConta(revendaId);

  const fechar = () => {
    if (criar.isPending) return;
    setPasso(1);
    setNome('');
    setEmail('');
    setGNome('');
    setGSobrenome('');
    setErro(null);
    aoFechar();
  };

  const passo1Ok = nome.trim().length >= 2 && emailValido(email.trim()) && gNome.trim().length >= 2;

  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && fechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Nova Conta de cliente</DialogTitle>
          <DialogDescription>
            {passo === 1
              ? 'Passo 1 de 2: o nome da Conta e quem vai ser o Gerente dela.'
              : 'Passo 2 de 2: os dados fiscais do cliente. Ficam guardados na Conta; o sistema não cobra o seu cliente.'}
          </DialogDescription>
        </DialogHeader>

        {passo === 1 ? (
          <form
            className="space-y-3"
            aria-label="Nome da Conta e Gerente"
            onSubmit={(e) => {
              e.preventDefault();
              if (passo1Ok) setPasso(2);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="conta-nome">Nome da Conta</Label>
              <Input id="conta-nome" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} required />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Label htmlFor="conta-gerente-email">Email do Gerente</Label>
                <DicaDoCampo
                  rotulo="Email do Gerente"
                  texto="Quem recebe este convite vira o Gerente da Conta e passa a ver tudo dentro dela. Confira o email do seu cliente."
                />
              </div>
              <Input id="conta-gerente-email" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="conta-gerente-nome">Nome do Gerente</Label>
                <Input id="conta-gerente-nome" value={gNome} maxLength={60} onChange={(e) => setGNome(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="conta-gerente-sobrenome">Sobrenome</Label>
                <Input id="conta-gerente-sobrenome" value={gSobrenome} maxLength={80} onChange={(e) => setGSobrenome(e.target.value)} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              A Conta já vem com 5 Lojas no plano. O Gerente cria as Lojas e a equipe depois de entrar.
            </p>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={fechar}>
                Cancelar
              </Button>
              <Button type="submit" disabled={!passo1Ok}>
                Continuar
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="space-y-3">
            <Button type="button" variant="ghost" size="sm" className="gap-1" onClick={() => setPasso(1)} disabled={criar.isPending}>
              <ArrowLeft className="h-4 w-4" />
              Voltar
            </Button>
            <DadosFiscaisForm
              inicial={{ ...FORMULARIO_VAZIO, invoice_email: email.trim() }}
              salvando={criar.isPending}
              erroDoServidor={erro}
              rotuloSalvar="Criar Conta e enviar convite"
              onCancelar={fechar}
              onSalvar={(fiscais) => {
                setErro(null);
                criar.mutate(
                  { nome: nome.trim(), gerente: { email: email.trim(), nome: gNome.trim(), sobrenome: gSobrenome.trim() }, fiscais },
                  {
                    onSuccess: () => {
                      toast.success('Conta criada', {
                        description: `O convite foi para ${email.trim()}. A Conta aparece na lista como Ativa.`,
                      });
                      fechar();
                    },
                    onError: (e) => setErro(mensagemDoErroDoPainel(e)),
                  },
                );
              }}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function EditarConta(props: { conta: { id: string; nome: string } | null; aoFechar: () => void }) {
  const { conta, aoFechar } = props;
  const dados = useDadosDaConta(conta?.id ?? null);
  const editar = useEditarConta();
  const [nome, setNome] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const nomeAtual = nome ?? dados.data?.nome ?? conta?.nome ?? '';

  const salvarNome = (e: React.FormEvent) => {
    e.preventDefault();
    if (!conta) return;
    editar.mutate(
      { contaId: conta.id, nome: nomeAtual.trim() },
      {
        onSuccess: () => toast.success('Nome salvo'),
        onError: (x) => toast.error(mensagemDoErroDoPainel(x)),
      },
    );
  };

  return (
    <Dialog open={!!conta} onOpenChange={(v) => !v && !editar.isPending && aoFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Editar Conta</DialogTitle>
          <DialogDescription>O nome da Conta e os dados fiscais do cliente. O que está dentro da Conta é só do cliente.</DialogDescription>
        </DialogHeader>
        {dados.isLoading ? (
          <Skeleton className="h-40 w-full" />
        ) : dados.isError ? (
          <p className="text-sm text-destructive">{mensagemDoErroDoPainel(dados.error)}</p>
        ) : (
          <div className="space-y-6">
            <form onSubmit={salvarNome} className="flex flex-wrap items-end gap-2" aria-label="Nome da Conta">
              <div className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor="editar-conta-nome">Nome da Conta</Label>
                <Input id="editar-conta-nome" value={nomeAtual} maxLength={80} onChange={(e) => setNome(e.target.value)} />
              </div>
              <Button type="submit" variant="outline" disabled={editar.isPending || nomeAtual.trim().length < 2} className="gap-2">
                {editar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar nome
              </Button>
            </form>
            {dados.data && conta && (
              <DadosFiscaisForm
                inicial={dados.data.fiscais}
                salvando={editar.isPending}
                erroDoServidor={erro}
                rotuloSalvar="Salvar dados fiscais"
                onSalvar={(fiscais) => {
                  setErro(null);
                  editar.mutate(
                    { contaId: conta.id, nome: nomeAtual.trim(), fiscais },
                    {
                      onSuccess: () => {
                        toast.success('Dados fiscais salvos');
                        aoFechar();
                      },
                      onError: (x) => setErro(mensagemDoErroDoPainel(x)),
                    },
                  );
                }}
              />
            )}
          </div>
        )}
        <DialogFooter className="sm:justify-start">
          <Button type="button" variant="ghost" onClick={aoFechar} disabled={editar.isPending}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function TrocarEmailDoGerente(props: { conta: ContaDoCliente | null; revendaId?: string | null; aoFechar: () => void }) {
  const { conta, revendaId, aoFechar } = props;
  const [email, setEmail] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const trocar = useTrocarEmailDoGerente(revendaId);
  const pendente = conta?.gerenteStatus === 'pending';

  const fechar = () => {
    if (trocar.isPending) return;
    setEmail('');
    setErro(null);
    aoFechar();
  };

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    if (!conta) return;
    setErro(null);
    trocar.mutate(
      { contaId: conta.id, email: email.trim() },
      {
        onSuccess: (r) => {
          toast.success(r?.situacao === 'convite_enviado' ? 'Convite enviado para o novo email' : 'Confirmações enviadas', {
            description: r?.situacao === 'convite_enviado'
              ? 'O convite antigo deixou de valer. Quem aceitar o novo vira o Gerente da Conta.'
              : 'A troca vale quando o novo email e o Gerente de hoje confirmarem, cada um no próprio email.',
          });
          setEmail('');
          aoFechar();
        },
        onError: (x) => setErro(mensagemDoErroDoPainel(x)),
      },
    );
  };

  return (
    <Dialog open={!!conta} onOpenChange={(v) => !v && fechar()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Trocar o email do Gerente</DialogTitle>
          <DialogDescription>
            {pendente
              ? 'O convite ainda não foi aceito: ele vai para o email novo e o antigo deixa de valer.'
              : 'O Gerente já entrou no sistema: a troca só vale quando o email novo e o Gerente de hoje confirmarem, cada um no próprio email.'}
          </DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={enviar} aria-label="Novo email do Gerente">
          <p className="text-sm text-muted-foreground">
            Email de hoje: <span className="break-all font-medium text-foreground">{conta?.gerenteEmail ?? ''}</span>
          </p>
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label htmlFor="troca-email-novo">Novo email do Gerente</Label>
              <DicaDoCampo
                rotulo="Novo email do Gerente"
                texto="Quem usa este email vira o Gerente da Conta e vê tudo dentro dela. Os emails de confirmação saem com a sua marca."
              />
            </div>
            <Input
              id="troca-email-novo"
              type="email"
              autoComplete="off"
              value={email}
              maxLength={254}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          {erro && <p className="text-sm text-destructive" role="alert">{erro}</p>}
          <DialogFooter className="gap-2 sm:justify-start">
            <Button type="submit" disabled={trocar.isPending || !emailValido(email.trim())} className="gap-2">
              {trocar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {pendente ? 'Trocar e enviar o convite' : 'Enviar as confirmações'}
            </Button>
            <Button type="button" variant="ghost" onClick={fechar} disabled={trocar.isPending}>
              Cancelar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
