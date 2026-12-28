import { EmptyState } from '@/components/shared/EmptyState';
import { AlertTriangle, BarChart3, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ResponsiveTable, type ResponsiveColumn } from '@/components/shared/ResponsiveTable';
import { Skeleton } from '@/components/ui/skeleton';
import { PageHeader } from '@/components/shared/PageHeader';
import { useStoreComparison } from '@/hooks/useStoreComparison';

const numberFmt = new Intl.NumberFormat('pt-BR');

/**
 * Comparação de métricas entre as lojas do Gerente. Rota protegida por
 * RoleGuard (gerente; superadmin também acessa por bypass).
 */
const StoreComparison = () => {
  const { metrics, isLoading, error, tentarDeNovo, semContaEscolhida } = useStoreComparison();

  const totals = metrics.reduce(
    (acc, m) => ({
      contacts: acc.contacts + m.contacts,
      conversations: acc.conversations + m.conversations,
      messages: acc.messages + m.messages,
    }),
    { contacts: 0, conversations: 0, messages: 0 },
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Comparar Lojas"
        helpKey="page:store-comparison"
        description="Métricas lado a lado das Lojas da sua Conta."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Comparar Lojas' },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle>Visão comparativa</CardTitle>
          {/* Achado 75: os números são o total desde o início, sem período. */}
          <CardDescription>Contatos, conversas e mensagens por Loja, no total desde o início de cada uma.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full rounded" />
              ))}
            </div>
          ) : error ? (
            <EmptyState
              icon={<AlertTriangle />}
              title="Não foi possível carregar a comparação."
              description="As Lojas continuam lá; foi a leitura dos números que falhou. Tente de novo em alguns segundos."
              action={{ label: 'Tentar de novo', onClick: tentarDeNovo, icon: <RefreshCw className="h-4 w-4" /> }}
            />
          ) : semContaEscolhida ? (
            <EmptyState
              icon={<BarChart3 />}
              title="Escolha uma Conta para comparar as Lojas dela."
              description="Use o seletor no topo da tela e escolha uma Conta (não uma Loja). As Lojas dessa Conta aparecem aqui."
            />
          ) : metrics.length === 0 ? (
            <EmptyState
              icon={<BarChart3 />}
              title="Nenhuma Loja na sua Conta ainda."
              description='Crie a primeira em Equipe, no botão "Nova Loja", e ela aparece aqui.'
            />
          ) : (
            // A linha "Total" é uma linha comum com id próprio, em negrito —
            // a ResponsiveTable não tem rodapé, e no cartão o total precisa
            // aparecer do mesmo jeito que as lojas.
            <ResponsiveTable
              ariaLabel="Comparativo das Lojas"
              rows={[
                ...metrics,
                { id: '__total__', name: 'Total', contacts: totals.contacts, conversations: totals.conversations, messages: totals.messages },
              ]}
              rowKey={(m) => m.id}
              rowClassName={(m) => (m.id === '__total__' ? 'border-t-2 font-semibold' : undefined)}
              columns={[
                { key: 'loja', header: 'Loja', card: 'title', cellClassName: 'font-medium', cell: (m) => m.name },
                { key: 'contatos', header: 'Contatos', headClassName: 'text-right', cellClassName: 'text-right', cell: (m) => numberFmt.format(m.contacts) },
                { key: 'conversas', header: 'Conversas', headClassName: 'text-right', cellClassName: 'text-right', cell: (m) => numberFmt.format(m.conversations) },
                { key: 'mensagens', header: 'Mensagens', headClassName: 'text-right', cellClassName: 'text-right', cell: (m) => numberFmt.format(m.messages) },
              ]}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default StoreComparison;
