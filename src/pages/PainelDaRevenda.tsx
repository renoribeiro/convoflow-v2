/**
 * O painel da Revenda (fase F6), em /revenda.
 *
 * Fica FORA do painel das Contas (/dashboard): o login de Revenda não tem
 * Conta e nunca monta uma tela com dado de cliente. A PortaDeEntrada manda o
 * login de Revenda para cá; aqui, quem não é Revenda volta para o /dashboard.
 *
 * Abas: Clientes (as Contas), Marca (a própria), Domínios (os próprios; ligar
 * domínio novo espera a chave do Vercel), Pagamento (F4: o plano, a próxima
 * fatura, as faturas e o cartão, pelo portal do Stripe) e Equipe (os logins
 * da Revenda). O portal do Stripe volta para ?aba=pagamento. Tudo pelas funções do banco revenda_* e pela função
 * revenda-painel, com a regra de alcance minha_revenda_id.
 */
import { useEffect, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { Building2, CreditCard, Globe, LogOut, Palette, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FeatureHelp } from '@/components/shared/FeatureHelp';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Logo } from '@/components/marca/Logo';
import { AccountStatusScreen } from '@/components/auth/AccountStatusScreen';
import { EsqueletoDaEntrada } from '@/components/auth/PortaDeEntrada';
import { MaintenanceScreen } from '@/components/maintenance/MaintenanceScreen';
import { EditorDeMarca } from '@/components/admin/marcas/EditorDeMarca';
import { DominiosDaMarca } from '@/components/admin/marcas/DominiosDaMarca';
import { PreviaDaMarca } from '@/components/admin/marcas/PreviaDaMarca';
import { ContasDosClientes } from '@/components/revenda/ContasDosClientes';
import { LoginsDaRevenda } from '@/components/revenda/LoginsDaRevenda';
import { PagamentoDoPainel } from '@/components/revenda/PagamentoDoPainel';
import { useAuth } from '@/contexts/AuthContext';
import { useRole, useTenant } from '@/contexts/TenantContext';
import { useMaintenanceMode } from '@/hooks/useMaintenanceMode';
import { calcularCoresDaMarca } from '@/lib/marca/cores';
import { desligadaPorFaltaDosTermos } from '@/lib/marca/formulario';
import { COR_DA_SITUACAO, ROTULO_DA_SITUACAO, situacaoSegura } from '@/lib/marca/situacaoDoDominio';
import { urlDoArquivoDaMarca } from '@/lib/revenda/marcaDaMinhaRevenda';
import {
  mensagemDoErroDoPainel,
  useMarcaDaRevendaLogada,
  usePainelDaRevenda,
  useServidorDeDominios,
  type PainelDaRevenda as Painel,
} from '@/lib/revenda/painel';
import { decidirPainelDaRevenda } from '@/lib/revenda/entrada';

function Resumo({ painel }: { painel: Painel }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <Card>
        <CardHeader className="pb-2">
          <CardDescription>Contas ativas</CardDescription>
          <CardTitle className="text-3xl" data-testid="contas-ativas">{painel.contasAtivas}</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          As que você não suspendeu. É o número que entra na sua cobrança.
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardDescription>Suspensas por você</CardDescription>
          <CardTitle className="text-3xl">{painel.contasSuspensas}</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">
          De {painel.contasTotal} {painel.contasTotal === 1 ? 'Conta' : 'Contas'} no total.
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2">
          <CardDescription>Pagamento</CardDescription>
          <CardTitle className="text-base">
            {!painel.emAtraso ? (
              <StatusBadge status="success">Em dia</StatusBadge>
            ) : painel.bloqueando ? (
              <StatusBadge status="danger">Clientes bloqueados</StatusBadge>
            ) : (
              <StatusBadge status="warning">Em atraso: dia {painel.diasDeAtraso ?? 0} de 7</StatusBadge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground">Detalhes na aba Pagamento.</CardContent>
      </Card>
    </div>
  );
}

function AbaMarca({ painel }: { painel: Painel }) {
  const marca = useMarcaDaRevendaLogada(painel.revendaId);
  const [editando, setEditando] = useState(false);
  const cores = useMemo(
    () => (marca.data ? calcularCoresDaMarca(marca.data.cor_primaria, marca.data.cor_secundaria) : null),
    [marca.data],
  );
  if (marca.isLoading) return <Skeleton className="h-48 w-full" />;
  if (marca.isError) return <p className="text-sm text-destructive">{mensagemDoErroDoPainel(marca.error)}</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Nome, logos, ícone, cores e suporte que os seus clientes veem nos seus domínios e nos emails.
        </p>
        <Button type="button" size="sm" className="gap-2" onClick={() => setEditando(true)}>
          <Palette className="h-4 w-4" />
          {marca.data ? 'Editar marca' : 'Criar marca'}
        </Button>
      </div>
      {marca.data && cores ? (
        <>
          {!marca.data.ativa && (
            <p className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
              {desligadaPorFaltaDosTermos(marca.data)
                ? 'Desligada: falta o link dos Termos de Uso da sua empresa. Clique em "Editar marca", preencha o endereço e salve. Depois a equipe do sistema liga a marca.'
                : 'A sua marca está desligada pela equipe do sistema. Os seus domínios abrem com a marca padrão até ela ser ligada de novo.'}
            </p>
          )}
          <PreviaDaMarca
            nome={marca.data.nome}
            cores={cores}
            logoClaro={urlDoArquivoDaMarca(marca.data.logo_path)}
            logoEscuro={urlDoArquivoDaMarca(marca.data.logo_escuro_path)}
            icone={urlDoArquivoDaMarca(marca.data.icone_path)}
          />
          <p className="text-xs text-muted-foreground">Suporte mostrado aos clientes: {marca.data.email_suporte}</p>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">A sua marca ainda não foi criada.</p>
      )}
      {editando && (
        <EditorDeMarca
          revenda={{ id: painel.revendaId, nome: painel.nome }}
          marca={marca.data ?? null}
          aberta
          podeDesligar={false}
          aoFechar={() => setEditando(false)}
        />
      )}
    </div>
  );
}

function AbaDominios({ painel }: { painel: Painel }) {
  const marca = useMarcaDaRevendaLogada(painel.revendaId);
  const servidor = useServidorDeDominios(!!marca.data);
  const [aberta, setAberta] = useState(false);
  if (marca.isLoading) return <Skeleton className="h-32 w-full" />;
  if (!marca.data) {
    return <p className="text-sm text-muted-foreground">Crie a sua marca primeiro (aba Marca). Os domínios são da marca.</p>;
  }
  return (
    <div className="space-y-4">
      {servidor.data === false && (
        <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm" data-testid="dominio-pendente">
          <div className="mb-1 flex items-center gap-2">
            <StatusBadge status="warning">Pendente</StatusBadge>
            <span className="font-medium">Ligar domínio novo ainda não está disponível</span>
          </div>
          <p className="text-muted-foreground">
            A equipe do sistema ainda está configurando o servidor que liga domínios. Os domínios que já estão prontos
            continuam funcionando. Você recebe aviso quando liberar.
          </p>
        </div>
      )}
      {marca.data.dominios.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum domínio ainda.</p>
      ) : (
        <ul className="divide-y rounded-md border" aria-label="Domínios da marca">
          {marca.data.dominios.map((d) => {
            const s = situacaoSegura(d.situacao);
            return (
              <li key={d.dominio} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span className="min-w-0 truncate font-mono text-sm">{d.dominio}</span>
                <StatusBadge status={COR_DA_SITUACAO[s]}>{ROTULO_DA_SITUACAO[s]}</StatusBadge>
              </li>
            );
          })}
        </ul>
      )}
      <Button type="button" size="sm" variant="outline" className="gap-2" onClick={() => setAberta(true)}>
        <Globe className="h-4 w-4" />
        Ver e conferir domínios
      </Button>
      {aberta && <DominiosDaMarca marca={{ id: marca.data.id, nome: marca.data.nome }} aberta aoFechar={() => setAberta(false)} />}
    </div>
  );
}

const ABAS = ['clientes', 'marca', 'dominios', 'pagamento', 'equipe'] as const;

function Painel() {
  const { logout } = useAuth();
  const painel = usePainelDaRevenda();
  // Volta do portal do Stripe: ?aba=pagamento&cartao=atualizado.
  const [busca, setBusca] = useSearchParams();
  const pedida = busca.get('aba');
  const [aba, setAba] = useState<string>(ABAS.includes(pedida as (typeof ABAS)[number]) ? (pedida as string) : 'clientes');
  useEffect(() => {
    if (busca.get('cartao') === 'atualizado') {
      toast.success('Cartão atualizado', { description: 'As próximas cobranças usam o cartão novo.' });
      const resto = new URLSearchParams(busca);
      resto.delete('cartao');
      setBusca(resto, { replace: true });
    }
  }, [busca, setBusca]);

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3">
          <Logo variante="horizontal" className="h-8" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <h1 className="truncate text-base font-semibold">Painel da Revenda</h1>
              {/* Sem o link da documentação: a página de Ajuda fica no /dashboard, fora do alcance da Revenda. */}
              <FeatureHelp helpKey="page:revenda" docsLink={false} />
            </div>
            {painel.data && <p className="truncate text-xs text-muted-foreground">{painel.data.nome}</p>}
          </div>
          <Button type="button" variant="ghost" size="sm" className="gap-2" onClick={() => void logout()}>
            <LogOut className="h-4 w-4" />
            Sair
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-6">
        {painel.isLoading && <Skeleton className="h-28 w-full" />}
        {painel.isError && <p className="text-sm text-destructive">{mensagemDoErroDoPainel(painel.error)}</p>}
        {painel.data && (
          <>
            <Resumo painel={painel.data} />
            <Tabs value={aba} onValueChange={setAba}>
              <TabsList className="flex h-auto w-full flex-wrap justify-start">
                <TabsTrigger value="clientes" className="gap-1.5"><Building2 className="h-4 w-4" />Clientes</TabsTrigger>
                <TabsTrigger value="marca" className="gap-1.5"><Palette className="h-4 w-4" />Marca</TabsTrigger>
                <TabsTrigger value="dominios" className="gap-1.5"><Globe className="h-4 w-4" />Domínios</TabsTrigger>
                <TabsTrigger value="pagamento" className="gap-1.5"><CreditCard className="h-4 w-4" />Pagamento</TabsTrigger>
                <TabsTrigger value="equipe" className="gap-1.5"><Users className="h-4 w-4" />Equipe</TabsTrigger>
              </TabsList>
              <TabsContent value="clientes"><ContasDosClientes marca={painel.data.nome} /></TabsContent>
              <TabsContent value="marca"><AbaMarca painel={painel.data} /></TabsContent>
              <TabsContent value="dominios"><AbaDominios painel={painel.data} /></TabsContent>
              <TabsContent value="pagamento"><PagamentoDoPainel painel={painel.data} /></TabsContent>
              <TabsContent value="equipe"><LoginsDaRevenda /></TabsContent>
            </Tabs>
          </>
        )}
      </main>
    </div>
  );
}

export default function PainelDaRevenda() {
  const { session, isLoading: sessaoCarregando, logout } = useAuth();
  const { profile, loading: perfilCarregando } = useTenant();
  const papel = useRole();
  const manutencao = useMaintenanceMode({ enabled: !sessaoCarregando && !!session });
  const statusDoPerfil = (profile as { status?: string } | null)?.status ?? null;

  const decisao = decidirPainelDaRevenda({
    sessaoCarregando,
    temSessao: !!session,
    perfilCarregando: !!session && perfilCarregando,
    statusDoPerfil,
    papel,
    manutencaoLigada: manutencao.active,
  });

  const deveSair = decisao === 'sair';
  useEffect(() => {
    if (!deveSair) return;
    toast.error(statusDoPerfil === 'deleted' ? 'Este login foi excluído.' : 'Este login foi suspenso. Fale com quem administra a sua Revenda.');
    void logout();
  }, [deveSair, statusDoPerfil, logout]);

  switch (decisao) {
    case 'login':
      return <Navigate to="/auth" replace />;
    case 'dashboard':
      return <Navigate to="/dashboard" replace />;
    case 'carregando':
    case 'sair':
      return <EsqueletoDaEntrada />;
    case 'pendente':
      return <AccountStatusScreen status="pending" />;
    case 'manutencao':
      return (
        <MaintenanceScreen
          reason={manutencao.reason}
          startsAt={manutencao.startsAt}
          endsAt={manutencao.endsAt}
          onRecheck={manutencao.refetch}
        />
      );
    default:
      return <Painel />;
  }
}
