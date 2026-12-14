import { useQuery } from '@tanstack/react-query';
import { Barcode, ExternalLink, FileText, Lock, Receipt, RefreshCw, TimerOff, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/shared/EmptyState';
import { ResponsiveTable } from '@/components/shared/ResponsiveTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { supabase } from '@/integrations/supabase/client';
import { formatCents } from '@/lib/billing/adminBilling';
import { dataDoBoleto } from '@/lib/billing/boletoNaTela';
import { resumoDosBoletos, rotuloDoBoleto, type LinhaDoPainel } from '@/lib/billing/boletosAdmin';

/**
 * Administração › Faturamento › Boletos (superadmin, sessão 3 do boleto).
 * Quais Contas pagam por boleto, os boletos em aberto, os vencidos e as Contas
 * trancadas por boleto, com os links de cada um (o boleto, o PDF e a fatura,
 * páginas do Stripe). Lê public.boletos_painel(); nada aqui escreve.
 */
export function BoletosDaPlataforma() {
  const consulta = useQuery({
    queryKey: ['admin-billing', 'boletos'],
    retry: false,
    queryFn: async (): Promise<LinhaDoPainel[]> => {
      const { data, error } = await supabase.rpc('boletos_painel');
      if (error) throw new Error('Não foi possível carregar os boletos.');
      return (data ?? []) as LinhaDoPainel[];
    },
  });
  const agora = new Date();
  const linhas = consulta.data ?? [];
  const resumo = resumoDosBoletos(linhas, agora);
  const carregando = consulta.isLoading;
  const erro = consulta.error ? (consulta.error as Error).message : undefined;

  const colunas = [
    { key: 'conta', header: 'Conta', card: 'title' as const, cellClassName: 'font-medium', cell: (l: LinhaDoPainel) => l.conta ?? 'Conta apagada' },
    {
      key: 'situacao',
      header: 'Situação',
      card: 'badge' as const,
      cell: (l: LinhaDoPainel) => {
        const r = rotuloDoBoleto(l, agora);
        return <StatusBadge status={r.tom}>{r.texto}</StatusBadge>;
      },
    },
    { key: 'tipo', header: 'Boleto', cell: (l: LinhaDoPainel) => (l.primeira ? 'Assinatura' : 'Mensalidade') },
    { key: 'valor', header: 'Valor', cell: (l: LinhaDoPainel) => formatCents(l.valor_centavos) },
    { key: 'vence', header: 'Vencimento', cell: (l: LinhaDoPainel) => dataDoBoleto(l.vence_em) ?? '—' },
    {
      key: 'bloqueio',
      header: 'Bloqueio',
      cell: (l: LinhaDoPainel) =>
        l.situacao !== 'aberto' ? (l.pago_em ? `Pago em ${dataDoBoleto(l.pago_em)}` : '—') : l.bloqueia_em ? `0h de ${dataDoBoleto(l.bloqueia_em)}` : 'Não bloqueia',
    },
  ];
  const links = (l: LinhaDoPainel) => (
    <div className="flex flex-wrap gap-1">
      {l.situacao === 'aberto' && l.boleto_url ? (
        <Link href={l.boleto_url} rotulo={`Boleto de ${l.conta ?? 'Conta'}`} icone={<ExternalLink className="h-3.5 w-3.5" />}>
          Boleto
        </Link>
      ) : null}
      {l.situacao === 'aberto' && l.boleto_pdf ? (
        <Link href={l.boleto_pdf} rotulo={`PDF do boleto de ${l.conta ?? 'Conta'}`} icone={<FileText className="h-3.5 w-3.5" />}>
          PDF
        </Link>
      ) : null}
      {l.fatura_url ? (
        <Link href={l.fatura_url} rotulo={`Fatura de ${l.conta ?? 'Conta'} no Stripe`} icone={<Receipt className="h-3.5 w-3.5" />}>
          Fatura
        </Link>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-4" data-testid="boletos-da-plataforma">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Numero titulo="Contas no boleto" icone={<Users className="h-4 w-4 text-muted-foreground" />} valor={carregando ? null : resumo.contasNoBoleto} nota="Assinatura de hoje paga por boleto" />
        <Numero titulo="Boletos em aberto" icone={<Barcode className="h-4 w-4 text-muted-foreground" />} valor={carregando ? null : resumo.abertos.length} nota="Dentro do prazo" />
        <Numero titulo="Boletos vencidos" icone={<TimerOff className="h-4 w-4 text-muted-foreground" />} valor={carregando ? null : resumo.vencidos.length} nota="Sem pagamento depois do vencimento" />
        <Numero titulo="Contas bloqueadas" icone={<Lock className="h-4 w-4 text-muted-foreground" />} valor={carregando ? null : resumo.contasBloqueadas} nota="Passaram 3 dias do vencimento" />
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2 space-y-0">
          <div className="space-y-1.5">
            <CardTitle className="text-base">Em aberto</CardTitle>
            <CardDescription>
              Os boletos que ainda esperam pagamento, de todas as Contas. O link "Boleto" abre a página do Stripe com o
              código; "Fatura" abre a fatura.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" className="gap-2" onClick={() => consulta.refetch()} disabled={consulta.isFetching}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Atualizar
          </Button>
        </CardHeader>
        <CardContent>
          <ResponsiveTable
            ariaLabel="Boletos em aberto"
            rows={resumo.emAberto}
            rowKey={(l) => l.stripe_invoice_id}
            loading={carregando}
            error={erro}
            empty={<EmptyState compacto icon={<Barcode />} title="Nenhum boleto em aberto." />}
            columns={colunas}
            actions={links}
            actionsHeader="Links"
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pagos e anulados</CardTitle>
          <CardDescription>Os mais recentes primeiro. Anulado é o primeiro boleto que venceu sem pagamento: nada foi cobrado.</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveTable
            ariaLabel="Boletos pagos e anulados"
            rows={resumo.historico.slice(0, 50)}
            rowKey={(l) => l.stripe_invoice_id}
            loading={carregando}
            error={erro}
            empty={<EmptyState compacto icon={<Receipt />} title="Nenhum boleto pago ainda." />}
            columns={colunas}
            actions={links}
            actionsHeader="Links"
          />
        </CardContent>
      </Card>
    </div>
  );
}

function Numero({ titulo, icone, valor, nota }: { titulo: string; icone: ReactNode; valor: number | null; nota: string }) {
  return (
    <Card data-testid={`numero-${titulo}`}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{titulo}</CardTitle>
        {icone}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{valor === null ? <Skeleton className="h-8 w-12" /> : valor}</div>
        <p className="text-xs text-muted-foreground">{nota}</p>
      </CardContent>
    </Card>
  );
}

function Link({ href, rotulo, icone, children }: { href: string; rotulo: string; icone: ReactNode; children: ReactNode }) {
  return (
    <Button asChild variant="ghost" size="sm" className="h-8 gap-1 px-2">
      <a href={href} target="_blank" rel="noopener noreferrer" aria-label={rotulo}>
        {icone}
        {children}
      </a>
    </Button>
  );
}
