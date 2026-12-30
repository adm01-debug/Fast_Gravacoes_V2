import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  BarChart3, PieChart, Printer,
  ArrowUp, ArrowDown, Minus
} from 'lucide-react';
import {
  BarChart, Bar, PieChart as RechartsPieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from '@/lib/recharts';
import { cn } from '@/lib/utils';
import { BIMetrics } from './types';

const CHART_COLORS = {
  primary: 'hsl(var(--primary))',
  muted: 'hsl(var(--muted-foreground))',
};

interface ComparisonViewProps {
  biMetrics: BIMetrics;
  biMetrics2: BIMetrics;
  getPeriodLabel: (filter?: string, range?: { from: Date; to: Date }) => string;
  periodFilter2: string;
  customRange2: { from: Date; to: Date };
  getComparisonDelta: (a: number, b: number) => { delta: number; trend: 'up' | 'down' | 'neutral' };
  ComparisonKPICard: React.ComponentType<{ title: string; value1: number; value2: number; icon: React.ElementType; format?: (v: number) => string; higherIsBetter?: boolean }>;
}

/** Cartao que compara o mesmo indicador nos dois periodos. */
export function ComparisonKPICard({
  title,
  value1,
  value2,
  icon: Icon,
  format = (v) => v.toLocaleString('pt-BR'),
  higherIsBetter = true,
}: {
  title: string;
  value1: number;
  value2: number;
  icon: React.ElementType;
  format?: (v: number) => string;
  higherIsBetter?: boolean;
}) {
  // Divisao por zero: sem base no periodo 1 nao ha variacao percentual, so
  // "novo" quando o periodo 2 trouxe algo.
  let variacao: number | null = null;
  if (value1 !== 0) variacao = ((value2 - value1) / Math.abs(value1)) * 100;
  else if (value2 !== 0) variacao = 100;

  const melhorou =
    variacao === null ? null : higherIsBetter ? variacao > 0 : variacao < 0;
  const TrendIcon = variacao === null || variacao === 0 ? Minus : variacao > 0 ? ArrowUp : ArrowDown;

  return (
    <Card className="card-interactive">
      <CardContent className="pt-6">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 min-w-0">
            <p className="text-sm text-muted-foreground font-medium">{title}</p>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-2xl font-bold">{format(value1)}</span>
              <span className="text-xs text-muted-foreground">vs</span>
              <span className="text-2xl font-bold text-muted-foreground">{format(value2)}</span>
            </div>
            <div
              className={cn(
                'flex items-center gap-1 text-sm font-medium',
                melhorou === null
                  ? 'text-muted-foreground'
                  : melhorou
                    ? 'text-green-500'
                    : 'text-red-500'
              )}
            >
              <TrendIcon className="h-4 w-4" aria-hidden="true" />
              <span>
                {variacao === null
                  ? 'sem base no período 1'
                  : `${variacao > 0 ? '+' : ''}${variacao.toFixed(1)}%`}
              </span>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-primary/10 shrink-0">
            <Icon className="h-6 w-6 text-primary" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function BIComparisonView({
  biMetrics, biMetrics2, getPeriodLabel, periodFilter2, customRange2,
  getComparisonDelta}: ComparisonViewProps) {
  return (
    <>
      {/* Comparison Header */}
      <div className="flex items-center justify-center gap-4 py-6 animate-bounce-in">
        <Badge variant="default" className="text-lg py-3 px-6 shadow-glow-primary animate-pulse-glow">
          {getPeriodLabel()}
        </Badge>
        <span className="text-sm font-medium text-muted-foreground">vs</span>
        <Badge variant="secondary" className="text-lg py-3 px-6">
          {getPeriodLabel(periodFilter2, customRange2)}
        </Badge>
      </div>

      {/* Comparison Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="card-elevated hover:shadow-glow-primary transition-all duration-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChart className="h-5 w-5 text-primary" />
              Distribuição por Status
            </CardTitle>
            <CardDescription>Comparativo entre períodos</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              {[{ data: biMetrics, label: 'Período 1', prefix: '1' }, { data: biMetrics2, label: 'Período 2', prefix: '2' }].map(({ data, label, prefix }) => (
                <div key={prefix}>
                  <p className="text-sm text-center text-muted-foreground mb-2">{label}</p>
                  <ResponsiveContainer width="100%" height={200}>
                    <RechartsPieChart>
                      <Pie data={data.statusDistribution} cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={2} dataKey="value">
                        {data.statusDistribution.map((entry, index) => (
                          <Cell key={`cell-${prefix}-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </RechartsPieChart>
                  </ResponsiveContainer>
                  <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
                    <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                      Ver dados em tabela
                    </summary>
                    <div className="overflow-x-auto px-3 pb-3">
                      <table className="w-full text-[10px]">
                        <caption className="sr-only">OS por status na comparacao</caption>
                        <thead>
                          <tr className="text-left text-muted-foreground uppercase">
                            <th scope="col" className="py-1">Status</th>
                            <th scope="col" className="py-1 text-right">OS</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(data.statusDistribution ?? []).map((entry) => (
                            <tr key={`tab-${prefix}-${entry.name}`} className="border-t border-white/5">
                              <th scope="row" className="py-1 text-left font-bold">{entry.name}</th>
                              <td className="py-1 text-right">{entry.value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap justify-center gap-4 mt-4">
              {biMetrics.statusDistribution.map((entry) => (
                <div key={entry.name} className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: entry.color }} />
                  <span className="text-xs">{entry.name}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="card-elevated hover:shadow-glow-primary transition-all duration-300">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              Performance por Técnica
            </CardTitle>
            <CardDescription>Produção comparativa</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart
                data={(biMetrics.techniquePerformance ?? []).slice(0, 6).map((t1) => {
                  const t2 = biMetrics2?.techniquePerformance.find((t) => t.id === t1.id);
                  return { name: t1.name, 'Período 1': t1.produced, 'Período 2': t2?.produced ?? 0 };
                })}
                layout="vertical"
              >
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis type="number" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                <YAxis dataKey="name" type="category" width={80} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} />
                <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                <Legend />
                <Bar dataKey="Período 1" fill={CHART_COLORS.primary} radius={[0, 4, 4, 0]} />
                <Bar dataKey="Período 2" fill={CHART_COLORS.muted} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
              <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Ver dados em tabela
              </summary>
              <div className="overflow-x-auto px-3 pb-3">
                <table className="w-full text-[10px]">
                  <caption className="sr-only">Tecnica nos dois periodos</caption>
                  <thead>
                    <tr className="text-left text-muted-foreground uppercase">
                      <th scope="col" className="py-1">Técnica</th>
                      <th scope="col" className="py-1 text-right">Período 1</th>
                      <th scope="col" className="py-1 text-right">Período 2</th>
                    </tr>
                  </thead>
                  <tbody>
                    {biMetrics.techniquePerformance.slice(0, 6).map((t1) => {
                      const t2 = biMetrics2?.techniquePerformance.find((t) => t.id === t1.id);
                      return (
                        <tr key={`tab-${t1.id}`} className="border-t border-white/5">
                          <th scope="row" className="py-1 text-left font-bold">{t1.name}</th>
                          <td className="py-1 text-right">{t1.produced}</td>
                          <td className="py-1 text-right">{t2?.produced ?? 0}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          </CardContent>
        </Card>
      </div>

      {/* Machine Utilization Comparison Table */}
      <Card className="card-elevated overflow-hidden">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Printer className="h-5 w-5 text-primary" />
            Comparativo de Utilização por Máquina
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <caption className="sr-only">Maquinas e tecnicas nos dois periodos</caption>
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Máquina</th>
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Técnica</th>
                  <th className="text-center py-3 px-4 text-sm font-medium text-primary">P1 Jobs</th>
                  <th className="text-center py-3 px-4 text-sm font-medium text-primary">P1 Util.</th>
                  <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground">P2 Jobs</th>
                  <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground">P2 Util.</th>
                  <th className="text-right py-3 px-4 text-sm font-medium text-muted-foreground">Variação</th>
                </tr>
              </thead>
              <tbody>
                {(biMetrics.machineUtilization ?? []).map((m1) => {
                  const m2 = biMetrics2?.machineUtilization?.find((m) => m.machine === m1.machine);
                  const { delta, trend } = getComparisonDelta(m1.utilization, m2?.utilization ?? 0);
                  return (
                    <tr key={m1.machine} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4 font-medium">{m1.machine}</td>
                      <td className="py-3 px-4"><Badge variant="outline" className="text-xs">{m1.technique}</Badge></td>
                      <td className="py-3 px-4 text-center text-primary">{m1.totalJobs}</td>
                      <td className="py-3 px-4 text-center text-primary font-medium">{m1.utilization.toFixed(0)}%</td>
                      <td className="py-3 px-4 text-center text-muted-foreground">{m2?.totalJobs ?? 0}</td>
                      <td className="py-3 px-4 text-center text-muted-foreground">{(m2?.utilization ?? 0).toFixed(0)}%</td>
                      <td className="py-3 px-4 text-right">
                        <span className={cn("flex items-center justify-end gap-1 text-sm",
                          trend === 'up' ? "text-green-500" : trend === 'down' ? "text-red-500" : "text-muted-foreground"
                        )}>
                          {trend === 'up' ? <ArrowUp className="h-3 w-3" /> : trend === 'down' ? <ArrowDown className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                          {delta.toFixed(1)}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {/* Etapas 110/271 (UI-23): sem OS no primeiro periodo a tabela
                    mostrava so o cabecalho, e comparacao vazia nao se explica. */}
                {(biMetrics.machineUtilization ?? []).length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 px-4 text-center text-muted-foreground">
                      Nenhuma OS no primeiro período selecionado — sem base para comparar.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
