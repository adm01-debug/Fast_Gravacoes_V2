import { memo, useMemo } from 'react';
import { PieChart as PieChartIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip, asNumber } from '@/lib/recharts';
import { ABCCostPool, ABCJobCost } from '@/hooks/useABCCosts';

interface ABCCostBreakdownChartProps {
  costPools: ABCCostPool[];
  jobCosts: ABCJobCost[];
}

const COLORS = [
  'hsl(var(--primary))',
  'hsl(var(--chart-2))',
  'hsl(var(--chart-3))',
  'hsl(var(--chart-4))',
  'hsl(var(--chart-5))',
  'hsl(217 91% 60%)',
];

export const ABCCostBreakdownChart = memo(function ABCCostBreakdownChart({ costPools, jobCosts }: ABCCostBreakdownChartProps) {
  const data = useMemo(() => {
    return costPools.map((pool, index) => {
      const poolCosts = jobCosts.filter(jc => jc.cost_pool_id === pool.id);
      const totalCost = poolCosts.reduce((sum, c) => sum + Number(c.total_cost), 0);

      return {
        name: pool.name,
        value: totalCost,
        color: COLORS[index % COLORS.length],
      };
    }).filter(d => d.value > 0);
  }, [costPools, jobCosts]);

  const totalCost = useMemo(() => data.reduce((sum, d) => sum + d.value, 0), [data]);

  const renderCustomLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: {
    cx?: number; cy?: number; midAngle?: number; innerRadius?: number; outerRadius?: number; percent?: number;
  }) => {
    if ((percent ?? 0) < 0.05) return null;
    const RADIAN = Math.PI / 180;
    const cX = cx ?? 0, cY = cy ?? 0, ang = midAngle ?? 0, ir = innerRadius ?? 0, or = outerRadius ?? 0;
    const radius = ir + (or - ir) * 0.5;
    const x = cX + radius * Math.cos(-ang * RADIAN);
    const y = cY + radius * Math.sin(-ang * RADIAN);

    return (
      <text
        x={x}
        y={y}
        fill="white"
        textAnchor="middle"
        dominantBaseline="central"
        className="text-xs font-medium"
      >
        {`${((percent ?? 0) * 100).toFixed(0)}%`}
      </text>
    );
  };

  return (
    <Card className="card-glass">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-title">
          <PieChartIcon className="h-5 w-5 text-primary" />
          Distribuição de Custos
        </CardTitle>
      </CardHeader>
      <CardContent>
        {data.length > 0 ? (
          <>
            <div className="text-center mb-4">
              <p className="text-sm text-muted-foreground">Custo Total Alocado</p>
              <p className="text-display text-primary">
                {totalCost.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
              </p>
            </div>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={data}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={renderCustomLabel}
                  outerRadius={100}
                  innerRadius={50}
                  fill="#8884d8"
                  dataKey="value"
                  strokeWidth={2}
                  stroke="hsl(var(--background))"
                >
                  {data.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px',
                  }}
                  formatter={(value) => [
                    asNumber(value).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
                    'Custo'
                  ]}
                />
                <Legend
                  formatter={(value) => <span className="text-sm">{value}</span>}
                />
              </PieChart>
            </ResponsiveContainer>
        {/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
        <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
          <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Ver dados em tabela
          </summary>
          <div className="overflow-x-auto px-3 pb-3">
            <table className="w-full text-[10px]">
              <caption className="sr-only">Custo por categoria</caption>
              <thead>
                <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Categoria</th><th scope="col" className="py-1 text-right">Custo</th></tr>
              </thead>
              <tbody>
              {(data || []).map((d, i) => (
                <tr key={`tab-${i}`} className="border-t border-white/5">
                  <th scope="row" className="py-1 text-left font-bold">{d.name}</th>
                <td className="py-1 text-right">{d.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
                </tr>
              ))}
              </tbody>
            </table>
          </div>
        </details>
          </>
        ) : (
          <div className="h-[300px] flex items-center justify-center text-muted-foreground">
            Nenhum custo alocado ainda
          </div>
        )}
      </CardContent>
    </Card>
  );
});
