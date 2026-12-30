import { tooltipFormatter, Brain, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Cell, type ValueType } from '@/lib/recharts';
import type { MachinePrediction, PredictionHistory } from '@/features/analytics/hooks/useMLPredictions';
import { calcularTendenciaRisco } from '@/components/ml/riskTrend';

interface MLRiskDistributionChartProps {
  predictions: MachinePrediction[];
  // A.4.84: a seta de tendência era decidida só pela foto do momento (o
  // comentário no código dizia "simulated - would use historical data"). Com o
  // histórico de previsões ela compara o agora com a última leitura registrada.
  history?: PredictionHistory[];
}

export function MLRiskDistributionChart({ predictions, history }: MLRiskDistributionChartProps) {
  // Create risk distribution data
  const riskRanges = [
    { range: '0-20', label: 'Mínimo', color: '#22c55e', count: 0 },
    { range: '20-40', label: 'Baixo', color: '#84cc16', count: 0 },
    { range: '40-60', label: 'Médio', color: '#eab308', count: 0 },
    { range: '60-80', label: 'Alto', color: '#f97316', count: 0 },
    { range: '80-100', label: 'Crítico', color: 'hsl(24, 95%, 50%)', count: 0 },
  ];

  predictions.forEach(p => {
    const score = Number(p.risk_score);
    if (score < 20) riskRanges[0].count++;
    else if (score < 40) riskRanges[1].count++;
    else if (score < 60) riskRanges[2].count++;
    else if (score < 80) riskRanges[3].count++;
    else riskRanges[4].count++;
  });

  const highRiskCount = predictions.filter(p => Number(p.risk_score) >= 60).length;
  const totalCount = predictions.length;
  const highRiskPercentage = totalCount > 0 ? (highRiskCount / totalCount) * 100 : 0;

  // A.4.84: tendência vem de prediction_history; sem histórico a tela é honesta
  // e mostra "sem histórico" em vez de inventar uma seta.
  const tendencia = calcularTendenciaRisco(predictions, history);

  const getTrendIcon = () => {
    if (tendencia.direcao === 'alta') return <TrendingUp className="h-4 w-4 text-destructive" aria-label="Tendência de alta" />;
    if (tendencia.direcao === 'queda') return <TrendingDown className="h-4 w-4 text-success" aria-label="Tendência de queda" />;
    if (tendencia.direcao === 'estavel') return <Minus className="h-4 w-4 text-warning" aria-label="Tendência estável" />;
    return <Minus className="h-4 w-4 text-muted-foreground" aria-label="Sem histórico de previsão" />;
  };

  const trendLabel =
    tendencia.direcao === 'sem-historico'
      ? 'sem histórico'
      : tendencia.direcao === 'estavel'
        ? 'estável vs. última análise'
        : `${(tendencia.variacaoPontos ?? 0) > 0 ? '+' : ''}${tendencia.variacaoPontos ?? 0} p.p. vs. última análise`;

  return (
    <Card className="card-glass">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center justify-between text-lg text-title">
          <span className="flex items-center gap-2">
            <Brain className="h-5 w-5 text-primary" />
            Distribuição de Risco
          </span>
          <div className="flex items-center gap-2 text-sm font-normal">
            {getTrendIcon()}
            <span className="text-muted-foreground">
              {highRiskPercentage.toFixed(0)}% alto risco · {trendLabel}
            </span>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={riskRanges} margin={{ top: 10, right: 10, left: 0, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
            <XAxis
              dataKey="label"
              tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
              axisLine={{ stroke: 'hsl(var(--border))' }}
            />
            <YAxis
              tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
              axisLine={{ stroke: 'hsl(var(--border))' }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
              }}
              formatter={tooltipFormatter((value) => [`${value} máquinas`, 'Quantidade']}
            />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {riskRanges.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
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
              <caption className="sr-only">Maquinas por faixa de risco</caption>
              <thead>
                <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Faixa</th><th scope="col" className="py-1 text-right">Nível</th><th scope="col" className="py-1 text-right">Máquinas</th></tr>
              </thead>
              <tbody>
          {(riskRanges || []).map((d, i) => (
            <tr key={`tab-${i}`} className="border-t border-white/5">
              <th scope="row" className="py-1 text-left font-bold">{d.range}</th>
            <td className="py-1 text-right">{d.label}</td>
            <td className="py-1 text-right">{d.count}</td>
            </tr>
          ))}
              </tbody>
            </table>
          </div>
        </details>

        {/* Legend */}
        <div className="flex flex-wrap justify-center gap-4 mt-4">
          {riskRanges.map((range) => (
            <div key={range.range} className="flex items-center gap-2">
              <div
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: range.color }}
              />
              <span className="text-xs text-muted-foreground">
                {range.label}: {range.count}
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
