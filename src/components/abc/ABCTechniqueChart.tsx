import { tooltipFormatter, BarChart3 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, type ValueType, type NameType } from '@/lib/recharts';
import { TechniqueCostSummary } from '@/hooks/useABCCosts';
import { formatarMoeda } from "@/lib/format";

interface ABCTechniqueChartProps {
  data: TechniqueCostSummary[];
}

const COLORS = [
  'hsl(var(--primary))',
  'hsl(var(--chart-2))',
  'hsl(var(--chart-3))',
  'hsl(var(--chart-4))',
  'hsl(var(--chart-5))',
];

export function ABCTechniqueChart({ data }: ABCTechniqueChartProps) {
  const chartData = data
    .sort((a, b) => b.avg_unit_cost - a.avg_unit_cost)
    .slice(0, 10)
    .map((item, index) => ({
      name: item.technique_name.length > 15
        ? item.technique_name.substring(0, 15) + '...'
        : item.technique_name,
      fullName: item.technique_name,
      custo_unitario: item.avg_unit_cost,
      custo_total: item.total_cost,
      jobs: item.total_jobs,
      quantidade: item.total_quantity,
      color: COLORS[index % COLORS.length],
    }));

  return (
    <Card className="card-glass">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center gap-2 text-title">
          <BarChart3 className="h-5 w-5 text-primary" />
          Custo Unitário por Técnica
        </CardTitle>
      </CardHeader>
      <CardContent>
        {chartData.length > 0 ? (
          <>
          <ResponsiveContainer width="100%" height={350}>
            <BarChart data={chartData} layout="vertical" margin={{ left: 20, right: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
              <XAxis
                type="number"
                tickFormatter={(value) => formatarMoeda(value)}
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
              />
              <YAxis
                type="category"
                dataKey="name"
                width={120}
                tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '8px',
                }}
                formatter={tooltipFormatter((value, name: NameType) => {
                  if (name === 'custo_unitario') {
                    return [value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), 'Custo Unitário'];
                  }
                  return [value, name];
                }}
                labelFormatter={(label, payload) => {
                  if (payload && payload[0]) {
                    const item = payload[0].payload;
                    return `${item.fullName} (${item.jobs} jobs, ${item.quantidade.toLocaleString()} unid.)`;
                  }
                  return label;
                }}
              />
              <Bar dataKey="custo_unitario" radius={[0, 4, 4, 0]}>
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
          <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Ver dados em tabela
          </summary>
          <div className="overflow-x-auto px-3 pb-3">
            <table className="w-full text-[10px]">
              <caption className="sr-only">Custo e jobs por tecnica</caption>
              <thead>
                <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Técnica</th><th scope="col" className="py-1 text-right">Custo unit.</th><th scope="col" className="py-1 text-right">Custo total</th><th scope="col" className="py-1 text-right">Jobs</th></tr>
              </thead>
              <tbody>
            {(chartData || []).map((d, i) => (
              <tr key={`tab-${i}`} className="border-t border-white/5">
                <th scope="row" className="py-1 text-left font-bold">{d.fullName}</th>
              <td className="py-1 text-right">{d.custo_unitario.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
              <td className="py-1 text-right">{d.custo_total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</td>
              <td className="py-1 text-right">{d.jobs}</td>
              </tr>
            ))}
              </tbody>
            </table>
          </div>
        </details>
          </>
        ) : (
          <div className="h-[350px] flex items-center justify-center text-muted-foreground">
            Nenhum dado de custo disponível
          </div>
        )}
      </CardContent>
    </Card>
  );
}
