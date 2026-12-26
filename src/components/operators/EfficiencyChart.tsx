import { tooltipFormatter, memo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { BarChart3 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Cell, type ValueType, type NameType } from '@/lib/recharts';
import { OperatorProductivityMetrics } from '@/features/production';

export const EfficiencyChart = memo(({ operators }: { operators: OperatorProductivityMetrics[] }) => {
  const chartData = operators
    .filter(o => o.isActive && o.totalJobsCompleted > 0)
    .slice(0, 10)
    .map(o => ({
      name: o.operatorName.split(' ')[0],
      efficiency: Math.round(o.efficiencyScore),
      jobs: o.totalJobsCompleted,
      pieces: o.totalPiecesProduced,
    }));

  if (chartData.length === 0) {
    return (
      <Card className="card-elevated">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Comparativo de Eficiência
          </CardTitle>
        </CardHeader>
        <CardContent className="h-[300px] flex items-center justify-center text-muted-foreground">
          Nenhum dado de produção disponível
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="card-elevated">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5" />
          Comparativo de Eficiência
        </CardTitle>
        <CardDescription>Top 10 operadores por score de eficiência</CardDescription>
      </CardHeader>
      <CardContent className="h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
            <XAxis type="number" domain={[0, 100]} className="text-xs" />
            <YAxis dataKey="name" type="category" width={80} className="text-xs" />
            <RechartsTooltip
              contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }}
              formatter={tooltipFormatter((value, name: NameType) => [
                `${value}${name === 'efficiency' ? '%' : ''}`,
                name === 'efficiency' ? 'Eficiência' : name === 'jobs' ? 'Jobs' : 'Peças'
              ]}
            />
            <Bar dataKey="efficiency" radius={[0, 4, 4, 0]}>
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.efficiency >= 80 ? 'hsl(var(--success))' : entry.efficiency >= 60 ? 'hsl(var(--warning))' : 'hsl(var(--destructive))'} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
        {/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
        <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
          <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Ver dados em tabela
          </summary>
          <div className="overflow-x-auto px-3 pb-3">
            <table className="w-full text-[10px]">
              <caption className="sr-only">Eficiencia por operador</caption>
              <thead>
                <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Operador</th><th scope="col" className="py-1 text-right">Eficiência (%)</th><th scope="col" className="py-1 text-right">Jobs</th><th scope="col" className="py-1 text-right">Peças</th></tr>
              </thead>
              <tbody>
          {(chartData || []).map((d, i) => (
            <tr key={`tab-${i}`} className="border-t border-white/5">
              <th scope="row" className="py-1 text-left font-bold">{d.name}</th>
            <td className="py-1 text-right">{d.efficiency}</td>
            <td className="py-1 text-right">{d.jobs}</td>
            <td className="py-1 text-right">{d.pieces}</td>
            </tr>
          ))}
              </tbody>
            </table>
          </div>
        </details>
      </CardContent>
    </Card>
  );
});

EfficiencyChart.displayName = 'EfficiencyChart';
