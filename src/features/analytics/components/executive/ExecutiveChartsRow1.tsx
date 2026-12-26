import { tooltipFormatter, useNavFeedback } from '@/hooks/useNavFeedback';
import { useNavigate } from 'react-router-dom';
import { BarChart3, TrendingUp } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, asNumber, type ValueType, type NameType } from '@/lib/recharts';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { ExecutiveKPIs } from '@/features/analytics/hooks/useExecutiveDashboard';

export function ExecutiveChartsRow1({ kpis, showComparison }: { kpis: ExecutiveKPIs; showComparison: boolean }) {
  const navigate = useNavigate();
  // A.18.73: o toque que troca de tela responde antes da rota montar.
  const { avancar: avancarImediato } = useNavFeedback();
  // A.9.65/A.9.28: o clique no cartão abria um toast "Drill-down: ..." sem
  // drill-down nenhum. Agora leva à tela que detalha o indicador.
  return (
    <>
<div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Production Trend */}
          <Card className="glass-card cursor-pointer hover:border-primary/20 transition-all" onPointerDown={avancarImediato} onClick={() => navigate('/report-builder?from=/executive')}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-blue-500" />
                    Tendência de Produção
                  </CardTitle>
                  <CardDescription>Produzido vs Meta diária</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={kpis.productionTrend}>
                    <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))'
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="target"
                      stroke="#94a3b8"
                      fill="#94a3b8"
                      fillOpacity={0.1}
                      name="Meta"
                    />
                    {showComparison && (
                      <Area
                        type="monotone"
                        dataKey="prevProduced"
                        stroke="#94a3b8"
                        fill="#94a3b8"
                        fillOpacity={0.2}
                        strokeDasharray="5 5"
                        name="Produzido (Período Ant.)"
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="produced"
                      stroke="#3b82f6"
                      fill="#3b82f6"
                      fillOpacity={0.4}
                      name="Produzido"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
{/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
              <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
                <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Ver dados em tabela
                </summary>
                <div className="overflow-x-auto px-3 pb-3">
                  <table className="w-full text-[10px]">
                    <caption className="sr-only">Meta e produzido por data</caption>
                    <thead>
                      <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Data</th><th scope="col" className="py-1 text-right">Meta</th><th scope="col" className="py-1 text-right">Produzido</th></tr>
                    </thead>
                    <tbody>
                {(kpis.productionTrend || []).map((d) => (
                  <tr key={`tab-${d.date}`} className="border-t border-white/5">
                    <th scope="row" className="py-1 text-left font-bold">{d.date}</th>
                    <td className="py-1 text-right">{d.target}</td>
                    <td className="py-1 text-right">{d.produced}</td>
                  </tr>
                ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </CardContent>
          </Card>

          {/* Efficiency Trend */}
          <Card className="glass-card cursor-pointer hover:border-primary/20 transition-all" onPointerDown={avancarImediato} onClick={() => navigate('/oee')}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-green-500" />
                    Eficiência ao Longo do Tempo
                  </CardTitle>
                  <CardDescription>Percentual de eficiência diária</CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={kpis.efficiencyTrend}>
                    <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip
                      formatter={tooltipFormatter((value, name: NameType) => [
                        `${asNumber(value).toFixed(1)}%`,
                        name === 'prevEfficiency' ? 'Eficiência (Ant.)' : 'Eficiência'
                      ]}
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))'
                      }}
                    />
                    {showComparison && (
                      <Line
                        type="monotone"
                        dataKey="prevEfficiency"
                        stroke="#94a3b8"
                        strokeWidth={2}
                        strokeDasharray="5 5"
                        dot={false}
                        name="prevEfficiency"
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey="efficiency"
                      stroke="#22c55e"
                      strokeWidth={2}
                      dot={{ fill: '#22c55e', r: 3 }}
                      name="efficiency"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
{/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
              <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
                <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Ver dados em tabela
                </summary>
                <div className="overflow-x-auto px-3 pb-3">
                  <table className="w-full text-[10px]">
                    <caption className="sr-only">Eficiencia por data</caption>
                    <thead>
                      <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Data</th><th scope="col" className="py-1 text-right">Eficiência (%)</th></tr>
                    </thead>
                    <tbody>
                {(kpis.efficiencyTrend || []).map((d) => (
                  <tr key={`tab-${d.date}`} className="border-t border-white/5">
                    <th scope="row" className="py-1 text-left font-bold">{d.date}</th>
                    <td className="py-1 text-right">{Number(d.efficiency).toFixed(1)}</td>
                  </tr>
                ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </CardContent>
          </Card>
        </div>
    </>
  );
}
