import { plural } from '@/lib/plural';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CreditCard,
  FlaskConical,
  Loader2,
  RefreshCw,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ResponsiveTable } from '@/components/shared/ResponsiveTable';
import { supabase } from '@/integrations/supabase/client';
import {
  ATTENDANT_STATE_LABEL,
  attendantBillingCheck,
  attendantBillingIssues,
  grantedAttendantsByConta,
  CONTA_BILLING_COLUMNS,
  currentMonthRevenue,
  formatCents,
  formatDate,
  formatMonth,
  statusLabel,
  summarizeContas,
  unrecoveredFailures,
  upcomingTotal,
  type BillingOverview,
  type ContaBillingRow,
  type FailedPayment,
  type LegacyConta,
  type MonthRevenue,
  type UpcomingCharge,
} from '@/lib/billing/adminBilling';
import { stripeService } from '@/services/stripeService';
import { CouponManager } from '@/components/admin/billing/CouponManager';
import { StripeConnectionStatus } from '@/components/admin/billing/StripeConnectionStatus';
import { AttendantSeatsDialog } from '@/components/admin/billing/AttendantSeatsDialog';
import { CobrancasDaPlataforma } from '@/components/admin/billing/CobrancasDaPlataforma';
import { BoletosDaPlataforma } from '@/components/admin/billing/BoletosDaPlataforma';

/**
 * Administração › Faturamento (superadmin).
 *
 * Duas fontes, cada uma no que sabe (ver src/lib/billing/adminBilling.ts):
 *   - as linhas das Contas: pagantes, teste, pagamento pendente, cancelamento
 *     agendado;
 *   - o Stripe ao vivo (stripe-admin › billing_overview): receita mensal,
 *     próximas cobranças, receita por mês, falhas.
 * A Conta com assinatura fora da conta do Stripe atual aparece à parte, com o
 * rótulo de conta antiga, e não entra em número nenhum.
 */
export function BillingDashboard() {
  const [aba, setAba] = useState('contas');

  const contasQuery = useQuery({
    queryKey: ['admin-billing', 'contas'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('tenants')
        .select(CONTA_BILLING_COLUMNS)
        .eq('kind', 'account')
        .order('name', { ascending: true });
      if (error) throw error;
      // Colunas novas (atendentes extras) ainda fora dos tipos gerados.
      return (data ?? []) as unknown as ContaBillingRow[];
    },
  });

  // Vagas extras de atendente concedidas nas Lojas, para somar por Conta.
  const lojasQuery = useQuery({
    queryKey: ['admin-billing', 'lojas-atendentes'],
    queryFn: async () => {
      // Cast local: colunas novas, fora dos tipos gerados.
      const { data, error } = await (supabase as any)
        .from('tenants')
        .select('kind, parent_tenant_id, atendentes_extra')
        .eq('kind', 'store');
      if (error) throw error;
      return (data ?? []) as Array<{ kind: string | null; parent_tenant_id: string | null; atendentes_extra: number | null }>;
    },
  });

  const stripeQuery = useQuery({
    queryKey: ['admin-billing', 'overview'],
    queryFn: () => stripeService.getBillingOverview(),
    retry: false,
  });

  const overview: BillingOverview | undefined = stripeQuery.data;
  const legacy = overview?.legacy ?? [];
  const legacyIds = new Set(legacy.map((l) => l.tenantId));
  const resumo = summarizeContas(contasQuery.data ?? [], legacyIds);
  const mesAtual = currentMonthRevenue(overview);
  const carregandoContas = contasQuery.isLoading;
  // Leitura que falhou nunca vira 0 nem "Nenhuma Conta" (lote E do checkup 2026-12).
  const contasFalharam = falhouSemDado(contasQuery);
  const lojasFalharam = falhouSemDado(lojasQuery);
  const stripeFalhou = falhouSemDado(stripeQuery);
  const valorDasContas = (n: number) => (carregandoContas ? null : contasFalharam ? '—' : n);
  const erroDasContas = contasFalharam ? (
    <ErroAoCarregar
      compacto
      oQue="as Contas"
      tentando={contasQuery.isFetching}
      onTentarDeNovo={() => void contasQuery.refetch()}
    />
  ) : undefined;
  const erroDoStripe = stripeFalhou ? (
    <ErroAoCarregar
      compacto
      titulo="O Stripe não respondeu."
      oQue="os dados do Stripe"
      tentando={stripeQuery.isFetching}
      onTentarDeNovo={() => void stripeQuery.refetch()}
    />
  ) : undefined;
  const carregandoStripe = stripeQuery.isLoading;
  const valorStripe = (v: string) => (carregandoStripe ? <Skeleton className="h-8 w-20" /> : overview ? v : '—');

  return (
    <div className="space-y-6">
      {/* ---- Pelas Contas ---- */}
      <section className="space-y-3" aria-labelledby="fat-contas">
        <h3 id="fat-contas" className="text-sm font-semibold text-muted-foreground">
          Pelas Contas
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Cartao
            titulo="Contas pagantes"
            icone={<CreditCard className="h-4 w-4 text-muted-foreground" />}
            valor={valorDasContas(resumo.pagantes.length)}
            nota="Assinatura ativa na conta do Stripe atual"
          />
          <Cartao
            titulo="Em teste"
            icone={<FlaskConical className="h-4 w-4 text-muted-foreground" />}
            valor={valorDasContas(resumo.emTeste.length)}
            nota={
              carregandoContas || contasFalharam
                ? ''
                : resumo.emTeste[0]?.trial_ends_at
                  ? `O próximo termina em ${formatDate(resumo.emTeste[0].trial_ends_at)}`
                  : 'Nenhum teste em andamento'
            }
          />
          <Cartao
            titulo="Pagamento pendente"
            icone={<AlertTriangle className="h-4 w-4 text-muted-foreground" />}
            valor={valorDasContas(resumo.pendentes.length)}
            nota="O Stripe ainda está tentando cobrar"
          />
          <Cartao
            titulo="Cancelamento agendado"
            icone={<CalendarClock className="h-4 w-4 text-muted-foreground" />}
            valor={valorDasContas(resumo.cancelamentos.length)}
            nota="Pagam até o fim do período e saem"
          />
        </div>
        {erroDasContas ?? null}
      </section>

      {/* ---- No Stripe, ao vivo ---- */}
      <section className="space-y-3" aria-labelledby="fat-stripe">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="fat-stripe" className="text-sm font-semibold text-muted-foreground">
            No Stripe, ao vivo
            {overview ? (
              <span className="ml-2 font-normal">
                (consultado às {new Date(overview.generatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})
              </span>
            ) : null}
          </h3>
          <Button
            variant="outline"
            size="sm"
            onClick={() => stripeQuery.refetch()}
            disabled={stripeQuery.isFetching}
            className="gap-2"
          >
            {stripeQuery.isFetching && !stripeQuery.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Atualizar
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Cartao
            titulo="Receita mensal recorrente"
            icone={<TrendingUp className="h-4 w-4 text-muted-foreground" />}
            valor={valorStripe(formatCents(overview?.mrr.net))}
            nota={
              overview
                ? `Plano ${formatCents(overview.mrr.plan)} · Lojas extras ${formatCents(overview.mrr.extraStores)} · Atendentes extras ${formatCents(overview.mrr.extraAttendants ?? 0)} · Cupons −${formatCents(overview.mrr.discounts)}`
                : 'Com Lojas extras, atendentes extras e cupons'
            }
          />
          <Cartao
            titulo="Próximas cobranças"
            icone={<CalendarClock className="h-4 w-4 text-muted-foreground" />}
            valor={valorStripe(String(overview?.upcoming.length ?? 0))}
            nota={overview ? `Somam ${formatCents(upcomingTotal(overview))}` : 'Uma por assinatura'}
          />
          <Cartao
            titulo="Recebido no mês"
            icone={<Wallet className="h-4 w-4 text-muted-foreground" />}
            valor={valorStripe(formatCents(mesAtual?.amount ?? 0))}
            nota={mesAtual ? `${formatMonth(mesAtual.month)} · ${plural(mesAtual.invoices, 'fatura paga', 'faturas pagas')}` : 'Faturas pagas no mês'}
          />
          <Cartao
            titulo="Pagamentos que falharam"
            icone={<XCircle className="h-4 w-4 text-muted-foreground" />}
            valor={valorStripe(String(overview?.failedPayments.length ?? 0))}
            nota={overview ? `Últimos 90 dias · ${unrecoveredFailures(overview)} sem recuperação` : 'Últimos 90 dias'}
          />
        </div>
        {stripeQuery.error ? (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>O Stripe não respondeu</AlertTitle>
            <AlertDescription>
              {(stripeQuery.error as Error).message} Sem o Stripe, as Contas com assinatura na conta antiga não puderam
              ser separadas: as listas das Contas podem incluí-las.
            </AlertDescription>
          </Alert>
        ) : null}
        {overview?.warnings.length ? (
          <Alert>
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <ul className="list-disc space-y-1 pl-4">
                {overview.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}
      </section>

      {legacy.length ? <ContasDaContaAntiga contas={legacy} /> : null}

      <Tabs value={aba} onValueChange={setAba} className="space-y-4">
        <TabsList className="h-auto max-w-full flex-wrap">
          <TabsTrigger value="contas">Contas</TabsTrigger>
          <TabsTrigger value="stripe">Stripe</TabsTrigger>
          <TabsTrigger value="cobrancas">Cobranças</TabsTrigger>
          <TabsTrigger value="boletos">Boletos</TabsTrigger>
          <TabsTrigger value="coupons">Cupons</TabsTrigger>
          <TabsTrigger value="conexao">Conexão</TabsTrigger>
        </TabsList>

        <TabsContent value="contas" className="space-y-4">
          <ListaDeContas
            titulo="Em teste"
            descricao="Filtradas pelo status do teste no Stripe, com a data em que o teste termina e a cobrança começa."
            linhas={resumo.emTeste}
            vazio="Nenhuma Conta em teste"
            erro={erroDasContas}
            carregando={carregandoContas}
            detalhe={{ header: 'Termina em', cell: (c) => formatDate(c.trial_ends_at) }}
          />
          <ListaDeContas
            titulo="Pagamento pendente"
            descricao="O cartão foi recusado e o Stripe está tentando de novo. A Conta continua liberada enquanto isso."
            linhas={resumo.pendentes}
            vazio="Nenhum pagamento pendente"
            erro={erroDasContas}
            carregando={carregandoContas}
            detalhe={{ header: 'Situação', cell: (c) => statusLabel(c.subscription_status) }}
          />
          <ListaDeContas
            titulo="Cancelamento agendado"
            descricao="A assinatura termina nesta data e não renova."
            linhas={resumo.cancelamentos}
            vazio="Nenhum cancelamento agendado"
            erro={erroDasContas}
            carregando={carregandoContas}
            detalhe={{ header: 'Cancela em', cell: (c) => formatDate(c.subscription_cancel_at) }}
          />
          <ListaDeContas
            titulo="Contas pagantes"
            descricao="Assinatura ativa. Lojas extras contratadas ao lado."
            linhas={resumo.pagantes}
            vazio="Nenhuma Conta pagante"
            erro={erroDasContas}
            carregando={carregandoContas}
            detalhe={{ header: 'Lojas extras', cell: (c) => String(c.store_slots_extra ?? 0) }}
          />
          {contasFalharam || lojasFalharam ? (
            <Card>
              <CardContent className="pt-6">
                <ErroAoCarregar
                  compacto
                  oQue="as vagas de atendente das Contas"
                  tentando={contasQuery.isFetching || lojasQuery.isFetching}
                  onTentarDeNovo={() => {
                    if (contasFalharam) void contasQuery.refetch();
                    if (lojasFalharam) void lojasQuery.refetch();
                  }}
                />
              </CardContent>
            </Card>
          ) : (
            <AtendentesPorConta
              contas={contasQuery.data ?? []}
              carregando={carregandoContas || lojasQuery.isLoading}
              concedidosPorConta={grantedAttendantsByConta(lojasQuery.data)}
              legacyIds={legacyIds}
            />
          )}
        </TabsContent>

        <TabsContent value="stripe" className="space-y-4">
          <ProximasCobrancas linhas={overview?.upcoming ?? []} carregando={carregandoStripe} erro={erroDoStripe} />
          <ReceitaPorMes linhas={overview?.revenueByMonth ?? []} carregando={carregandoStripe} erro={erroDoStripe} />
          <Falhas linhas={overview?.failedPayments ?? []} carregando={carregandoStripe} erro={erroDoStripe} />
        </TabsContent>

        <TabsContent value="cobrancas" className="space-y-4">
          <CobrancasDaPlataforma />
        </TabsContent>

        <TabsContent value="boletos" className="space-y-4">
          <BoletosDaPlataforma />
        </TabsContent>

        <TabsContent value="coupons" className="space-y-4">
          <CouponManager />
        </TabsContent>

        <TabsContent value="conexao" className="space-y-4">
          <StripeConnectionStatus />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Cartao({
  titulo,
  icone,
  valor,
  nota,
}: {
  titulo: string;
  icone: ReactNode;
  valor: ReactNode;
  nota: string;
}) {
  return (
    <Card data-testid={`cartao-${titulo}`}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{titulo}</CardTitle>
        {icone}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold" data-testid="valor">
          {valor === null ? <Skeleton className="h-8 w-20" /> : valor}
        </div>
        <p className="text-xs text-muted-foreground">{nota}</p>
      </CardContent>
    </Card>
  );
}

function ContasDaContaAntiga({ contas }: { contas: LegacyConta[] }) {
  return (
    <Card className="border-warning/30" data-testid="contas-conta-antiga">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertTriangle className="h-4 w-4 text-warning" />
          Fora da conta atual do Stripe
        </CardTitle>
        <CardDescription>
          A assinatura destas Contas está na conta ANTIGA do Stripe, que não se comunica mais com o ConvoFlow: nada do que
          acontece lá (renovação, cartão recusado, cancelamento) chega aqui. Elas não entram em nenhum número desta aba.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ResponsiveTable
          ariaLabel="Contas com assinatura na conta antiga do Stripe"
          rows={contas}
          rowKey={(c) => c.tenantId}
          columns={[
            { key: 'conta', header: 'Conta', card: 'title', cellClassName: 'font-medium', cell: (c) => c.contaName },
            {
              key: 'rotulo',
              header: 'Onde está',
              card: 'badge',
              cell: () => <Badge className="bg-warning/10 text-warning hover:bg-warning/10">Conta antiga do Stripe</Badge>,
            },
            { key: 'status', header: 'Situação gravada', cell: (c) => statusLabel(c.subscriptionStatus) },
            {
              key: 'assinatura',
              header: 'Assinatura',
              card: 'subtitle',
              cell: (c) => <span className="break-all font-mono text-xs">{c.subscriptionId}</span>,
            },
          ]}
        />
      </CardContent>
    </Card>
  );
}

function ListaDeContas({
  titulo,
  descricao,
  linhas,
  vazio,
  erro,
  carregando,
  detalhe,
}: {
  titulo: string;
  descricao: string;
  linhas: ContaBillingRow[];
  vazio: string;
  erro?: ReactNode;
  carregando: boolean;
  detalhe: { header: string; cell: (c: ContaBillingRow) => ReactNode };
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{titulo}</CardTitle>
        <CardDescription>{descricao}</CardDescription>
      </CardHeader>
      <CardContent>
        {erro ?? (
        <ResponsiveTable
          ariaLabel={titulo}
          rows={linhas}
          rowKey={(c) => c.id}
          loading={carregando}
          empty={vazio}
          columns={[
            { key: 'conta', header: 'Conta', card: 'title', cellClassName: 'font-medium', cell: (c) => c.name ?? '—' },
            { key: 'detalhe', header: detalhe.header, cell: detalhe.cell },
          ]}
        />
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Todas as Contas — pagantes, em teste e com acesso manual —, cada uma com o
 * botão que abre as vagas de atendente das Lojas dela. As quatro listas acima
 * separam por situação de cobrança; esta não, porque a vaga extra também é
 * dada a quem tem acesso manual.
 *
 * Entrega 2: ao lado, o concedido (soma das Lojas) × o cobrado pela assinatura
 * (gravado pelo stripe-webhook e pela sincronização). Diferença ou falta de
 * preço numa assinatura viva aparece no aviso do topo do cartão.
 */
function AtendentesPorConta({
  contas,
  carregando,
  concedidosPorConta,
  legacyIds,
}: {
  contas: ContaBillingRow[];
  carregando: boolean;
  concedidosPorConta: Record<string, number>;
  legacyIds: ReadonlySet<string>;
}) {
  const [aberta, setAberta] = useState<{ id: string; name: string | null } | null>(null);
  const problemas = attendantBillingIssues(contas, concedidosPorConta, legacyIds);
  const checar = (c: ContaBillingRow) => attendantBillingCheck(c, concedidosPorConta[c.id] ?? 0, legacyIds);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Atendentes por Loja</CardTitle>
        <CardDescription>
          Toda Loja tem 2 vagas de atendente. Para dar mais a uma Loja, ou definir o preço do atendente extra da Conta,
          abra a Conta em "Atendentes". Conta com acesso manual (sem assinatura) recebe as vagas sem cobrança.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {problemas.length ? (
          <Alert variant="destructive" data-testid="atendentes-divergencias">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Cobrança de atendentes extras fora do concedido</AlertTitle>
            <AlertDescription>
              <ul className="list-disc space-y-1 pl-4">
                {problemas.map(({ conta, check }) => (
                  <li key={conta.id}>
                    {conta.name ?? '—'}:{' '}
                    {check.state === 'sem_preco'
                      ? `${plural(check.concedidos, 'concedido', 'concedidos')} e nenhum preço definido. Abra "Atendentes" e defina o preço.`
                      : `${plural(check.concedidos, 'concedido', 'concedidos')}, ${plural(check.cobrados, 'cobrado', 'cobrados')}. Abra "Atendentes" e clique em "Sincronizar cobrança".`}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}
        <ResponsiveTable
          ariaLabel="Atendentes por Loja"
          rows={contas}
          rowKey={(c) => c.id}
          loading={carregando}
          empty="Nenhuma Conta"
          columns={[
            { key: 'conta', header: 'Conta', card: 'title', cellClassName: 'font-medium', cell: (c) => c.name ?? '—' },
            { key: 'concedidos', header: 'Extras concedidos', cell: (c) => String(concedidosPorConta[c.id] ?? 0) },
            {
              key: 'cobrados',
              header: 'Cobrados',
              cell: (c) => (checar(c).state === 'sem_cobranca' || checar(c).state === 'conta_antiga' ? '—' : String(c.atendentes_extra_cobrados ?? 0)),
            },
            {
              key: 'preco',
              header: 'Preço por extra',
              cell: (c) => (c.atendente_extra_preco_centavos ? `${formatCents(c.atendente_extra_preco_centavos)}/mês` : '—'),
            },
            {
              key: 'situacao',
              header: 'Situação',
              card: 'badge',
              cell: (c) => {
                const s = checar(c).state;
                const alerta = s === 'diferenca' || s === 'sem_preco';
                return (
                  <Badge variant={alerta ? 'destructive' : 'secondary'} data-testid={`situacao-${c.id}`}>
                    {ATTENDANT_STATE_LABEL[s]}
                  </Badge>
                );
              },
            },
          ]}
          actionsHeader="Vagas"
          actions={(c) => (
            <Button size="sm" variant="outline" onClick={() => setAberta({ id: c.id, name: c.name ?? null })}>
              Atendentes
            </Button>
          )}
        />
      </CardContent>
      <AttendantSeatsDialog conta={aberta} onOpenChange={(v) => !v && setAberta(null)} />
    </Card>
  );
}

function ProximasCobrancas({ linhas, carregando, erro }: { linhas: UpcomingCharge[]; carregando: boolean; erro?: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Próximas cobranças</CardTitle>
        <CardDescription>
          A próxima fatura de cada assinatura, já com Lojas extras e cupons. Quem agendou o cancelamento não aparece: não
          há próxima cobrança.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {erro ?? (
        <ResponsiveTable
          ariaLabel="Próximas cobranças"
          rows={linhas}
          rowKey={(u) => u.subscriptionId}
          loading={carregando}
          empty="Nenhuma cobrança prevista"
          columns={[
            { key: 'conta', header: 'Conta', card: 'title', cellClassName: 'font-medium', cell: (u) => u.contaName },
            { key: 'data', header: 'Data', cell: (u) => formatDate(u.date) },
            { key: 'valor', header: 'Valor', cell: (u) => formatCents(u.amount, u.currency) },
            { key: 'status', header: 'Situação', card: 'badge', cell: (u) => <Badge variant="secondary">{statusLabel(u.status)}</Badge> },
          ]}
        />
        )}
      </CardContent>
    </Card>
  );
}

function ReceitaPorMes({ linhas, carregando, erro }: { linhas: MonthRevenue[]; carregando: boolean; erro?: ReactNode }) {
  const recentes = [...linhas].reverse();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Receita recebida por mês</CardTitle>
        <CardDescription>
          Soma das faturas pagas nos últimos 12 meses, pelo horário de Brasília. Reembolsos não são descontados.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {erro ?? (
        <ResponsiveTable
          ariaLabel="Receita recebida por mês"
          rows={recentes}
          rowKey={(m) => m.month}
          loading={carregando}
          empty="Sem dados do Stripe"
          columns={[
            { key: 'mes', header: 'Mês', card: 'title', cellClassName: 'font-medium', cell: (m) => formatMonth(m.month) },
            { key: 'valor', header: 'Recebido', cell: (m) => formatCents(m.amount) },
            { key: 'faturas', header: 'Faturas pagas', cell: (m) => String(m.invoices) },
          ]}
        />
        )}
      </CardContent>
    </Card>
  );
}

function Falhas({ linhas, carregando, erro }: { linhas: FailedPayment[]; carregando: boolean; erro?: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Pagamentos que falharam</CardTitle>
        <CardDescription>
          Cobranças recusadas nos últimos 90 dias. "Recuperado" quer dizer que a mesma fatura foi paga depois.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {erro ?? (
        <ResponsiveTable
          ariaLabel="Pagamentos que falharam"
          rows={linhas}
          rowKey={(f) => f.chargeId}
          loading={carregando}
          empty="Nenhum pagamento falhou"
          columns={[
            { key: 'conta', header: 'Conta', card: 'title', cellClassName: 'font-medium', cell: (f) => f.contaName },
            { key: 'data', header: 'Data', cell: (f) => formatDate(f.date) },
            { key: 'valor', header: 'Valor', cell: (f) => formatCents(f.amount, f.currency) },
            { key: 'motivo', header: 'Motivo', cell: (f) => f.reason ?? '—' },
            {
              key: 'recuperado',
              header: 'Situação',
              card: 'badge',
              cell: (f) =>
                f.recovered ? <Badge variant="secondary">Recuperado</Badge> : <Badge variant="destructive">Não recuperado</Badge>,
            },
          ]}
        />
        )}
      </CardContent>
    </Card>
  );
}
