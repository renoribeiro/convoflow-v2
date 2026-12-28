
import { EmptyState } from '@/components/shared/EmptyState';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PieChart as PieChartIcon } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { DicaDoGrafico } from '@/components/shared/DicaDoGrafico';
import { DashboardCardSkeleton } from '@/components/shared/Skeleton';
import { CHART_SERIES } from '@/lib/chartColors';

const COLORS = CHART_SERIES;

interface SourceBreakdownProps {
  /** Contatos por fonte no período (já somados pelo nome da fonte). */
  data?: Array<{ name: string; value: number }>;
  isLoading?: boolean;
}

const RADIAN = Math.PI / 180;
const renderCustomizedLabel = ({
  cx, cy, midAngle, innerRadius, outerRadius, percent
}: any) => {
  // Lote 7: o número fica logo fora da fatia, na cor do texto. Dentro dela,
  // branco sumia nas fatias claras (lima e lilás do tema escuro).
  const radius = outerRadius + 14;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);

  return (
    <text
      x={x}
      y={y}
      fill="hsl(var(--foreground))"
      textAnchor={x > cx ? 'start' : 'end'}
      dominantBaseline="central"
      className="text-xs font-medium"
    >
      {`${(percent * 100).toFixed(0)}%`}
    </text>
  );
};

export const SourceBreakdown = ({ data, isLoading }: SourceBreakdownProps) => {
  const chartData = (data ?? []).filter((f) => f.value > 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Contatos por fonte</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="h-[300px] flex items-center justify-center">
            <DashboardCardSkeleton />
          </div>
        ) : chartData.length > 0 ? (
          <>
          {/* As fatias não têm texto: o leitor de tela lê a lista escondida. */}
          <ul className="sr-only">
            {chartData.map((f) => (
              <li key={f.name}>{`${f.name}: ${f.value}`}</li>
            ))}
          </ul>
          <div aria-hidden="true">
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                rootTabIndex={-1}
                data={chartData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={renderCustomizedLabel}
                outerRadius="64%"
                fill={CHART_SERIES[1]}
                dataKey="value"
              >
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip content={<DicaDoGrafico />} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
          </div>
          </>
        ) : (
          <EmptyState
            compacto
            icon={<PieChartIcon />}
            title="Nenhuma distribuição disponível"
            className="h-[300px] flex flex-col items-center justify-center"
          />
        )}
      </CardContent>
    </Card>
  );
};
