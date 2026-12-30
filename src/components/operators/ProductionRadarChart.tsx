import { memo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Target } from 'lucide-react';
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer } from '@/lib/recharts';
import { OperatorProductivityMetrics } from '@/features/production';

export const ProductionRadarChart = memo(({ operator }: { operator: OperatorProductivityMetrics }) => {
  const radarData = [
    { metric: 'Eficiência', value: operator.efficiencyScore, fullMark: 100 },
    { metric: 'Volume', value: Math.min(100, operator.totalJobsCompleted * 10), fullMark: 100 },
    { metric: 'Qualidade', value: Math.max(0, 100 - operator.lossRate * 5), fullMark: 100 },
    { metric: 'Velocidade', value: Math.min(100, operator.productionVelocity * 2), fullMark: 100 },
    { metric: 'Atividade', value: Math.min(100, operator.totalScans * 5), fullMark: 100 },
  ];

  return (
    <Card className="card-elevated">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Target className="h-5 w-5" />
          Perfil de Performance
        </CardTitle>
        <CardDescription>{operator.operatorName}</CardDescription>
      </CardHeader>
      <CardContent className="h-[300px]">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={radarData}>
            <PolarGrid className="stroke-border" />
            <PolarAngleAxis dataKey="metric" className="text-xs" />
            <PolarRadiusAxis angle={30} domain={[0, 100]} className="text-xs" />
            <Radar name={operator.operatorName} dataKey="value" stroke="hsl(var(--primary))" fill="hsl(var(--primary))" fillOpacity={0.3} />
          </RadarChart>
        </ResponsiveContainer>
        {/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
        <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
          <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
            Ver dados em tabela
          </summary>
          <div className="overflow-x-auto px-3 pb-3">
            <table className="w-full text-[10px]">
              <caption className="sr-only">Indicadores do radar de producao</caption>
              <thead>
                <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Indicador</th><th scope="col" className="py-1 text-right">Valor</th><th scope="col" className="py-1 text-right">Máximo</th></tr>
              </thead>
              <tbody>
          {(radarData || []).map((d, i) => (
            <tr key={`tab-${i}`} className="border-t border-white/5">
              <th scope="row" className="py-1 text-left font-bold">{d.metric}</th>
            <td className="py-1 text-right">{d.value.toFixed(1)}</td>
            <td className="py-1 text-right">{d.fullMark}</td>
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

ProductionRadarChart.displayName = 'ProductionRadarChart';
