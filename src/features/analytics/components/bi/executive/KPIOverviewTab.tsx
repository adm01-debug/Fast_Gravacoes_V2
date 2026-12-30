import { memo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import {
  TrendingUp, TrendingDown, CheckCircle2, Factory,
  AlertTriangle, Target, Clock, Zap, BrainCircuit, Sparkles
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip,
  ResponsiveContainer, Legend
} from '@/lib/recharts';
import { KPITooltip, KPI_DEFINITIONS } from '@/components/ui/kpi-tooltip';
import { KPIData, KPITargets } from '@/features/analytics/hooks/useKPIs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { SlidersHorizontal } from 'lucide-react';
import { formatarNumero } from '@/lib/format';

interface KPIOverviewTabProps {
  kpis: KPIData;
  visibleKPIs: Record<string, boolean>;
  completionRate: number;
  statusData: Array<{ name: string; value: number; color: string }>;
  handleDrillDown: (title: string, segment: "delayed" | "finished" | "lost" | "production" | "queue") => void;
  /**
   * Etapa 172: grava a meta do indicador. Sem este callback o painel e somente
   * leitura e o botao "Configurar indicador" nao teria o que fazer.
   */
  onTargetsChange?: (patch: Partial<KPITargets>) => void;
}

type TargetKey = keyof Pick<KPITargets, 'completionRate' | 'occupancyRate' | 'lossRate'>;

export type KPIOverviewTabComponentProps = KPIOverviewTabProps;

const KPIOverviewTabComponent = ({
  kpis, visibleKPIs, completionRate, statusData, handleDrillDown, onTargetsChange
}: KPIOverviewTabProps) => {
  const [editingTarget, setEditingTarget] = useState<TargetKey | null>(null);
  const [targetValue, setTargetValue] = useState('');
  const [targetError, setTargetError] = useState<string | null>(null);

  const openTargetDialog = (key: TargetKey) => {
    setEditingTarget(key);
    setTargetValue(String(kpis.targets[key]));
    setTargetError(null);
  };

  const closeTargetDialog = () => {
    setEditingTarget(null);
    setTargetError(null);
  };

  const saveTarget = () => {
    if (!editingTarget || !onTargetsChange) return;
    const parsed = Number(targetValue.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setTargetError('Informe um número maior que zero.');
      return;
    }
    // Teto de 100% so para as metas percentuais; a meta de perda idem.
    if (parsed > 100) {
      setTargetError('A meta não pode passar de 100%.');
      return;
    }
    onTargetsChange({ [editingTarget]: parsed } as Partial<KPITargets>);
    closeTargetDialog();
  };

  const targetLabel: Record<TargetKey, string> = {
    completionRate: 'Taxa de Conclusão',
    occupancyRate: 'Ocupação Média',
    lossRate: 'Índice de Perdas',
  };

  const configButton = (key: TargetKey) => (
    <Button
      type="button"
      variant="outline"
      size="sm"
      className="h-7 px-2 text-[10px] gap-1"
      disabled={!onTargetsChange}
      onClick={(event) => {
        event.stopPropagation();
        openTargetDialog(key);
      }}
    >
      <SlidersHorizontal className="h-3 w-3" />
      Configurar indicador
    </Button>
  );

  return (
    <div className="space-y-6">
      {/* Main Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {visibleKPIs.completion && (
          <KPITooltip
            title="Taxa de Conclusão"
            description="Percentual de jobs finalizados em relação ao total."
            formula="Jobs Concluídos / Total de Jobs"
            target={`≥ ${kpis.targets.completionRate}%`}
          >
            <Card
              className="glass-card hover-scale relative overflow-hidden group cursor-pointer"
              onClick={() => handleDrillDown('TAXA DE CONCLUSÃO', 'finished')}
            >
              {/* nested-interactive: os cards contem o botao "Configurar
                  indicador", entao o card nao pode ser role="button". */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleDrillDown('TAXA DE CONCLUSÃO', 'finished'); }}
                aria-label="Abrir detalhamento da Taxa de Conclusão"
                className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-20 focus:rounded-md focus:bg-background focus:px-2 focus:py-1 focus:text-xs focus:shadow"
              >
                Abrir detalhamento
              </button>

              <CardContent className="pt-4 sm:pt-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-muted-foreground">Taxa de Conclusão</p>
                    <p className="text-2xl sm:text-3xl font-bold">{completionRate.toFixed(1)}%</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Badge variant="outline" className={cn(
                        "h-5 px-1 text-[10px] gap-0.5 border-none bg-transparent",
                        kpis.comparison.completionRateDiff >= 0 ? "text-green-400" : "text-primary"
                      )}>
                        {kpis.comparison.completionRateDiff >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        {Math.abs(kpis.comparison.completionRateDiff).toFixed(1)}%
                      </Badge>
                      <span className="text-[10px] text-muted-foreground truncate">vs anterior</span>
                    </div>
                  </div>
                  <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl bg-green-500/20 flex items-center justify-center flex-shrink-0">
                    <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6 text-green-400" />
                  </div>
                </div>
                <div className="mt-3">{configButton('completionRate')}</div>
                <div className="relative mt-3">
                  <Progress value={completionRate} className="h-2 [&>div]:bg-green-500" />
                  <div className="absolute top-[-4px] w-[2px] h-4 bg-foreground/20" style={{ left: `${kpis.targets.completionRate}%` }} title={`Meta: ${kpis.targets.completionRate}%`} />
                </div>
              </CardContent>
            </Card>
          </KPITooltip>
        )}

        {visibleKPIs.occupancy && (
          <KPITooltip
            title="Ocupação Média"
            description="Percentual médio de utilização das máquinas."
            formula="Tempo em Uso / Tempo Disponível"
            target={`≥ ${kpis.targets.occupancyRate}%`}
          >
            <Card
              className="glass-card hover-scale group cursor-pointer"
              onClick={() => handleDrillDown('OCUPAÇÃO MÉDIA', 'production')}
            >
              {/* nested-interactive: os cards contem o botao "Configurar
                  indicador", entao o card nao pode ser role="button". */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleDrillDown('OCUPAÇÃO MÉDIA', 'production'); }}
                aria-label="Abrir detalhamento da Ocupação Média"
                className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-20 focus:rounded-md focus:bg-background focus:px-2 focus:py-1 focus:text-xs focus:shadow"
              >
                Abrir detalhamento
              </button>
              <CardContent className="pt-4 sm:pt-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-muted-foreground">Ocupação Média</p>
                    <p className="text-2xl sm:text-3xl font-bold">{kpis.averageOccupancy.toFixed(1)}%</p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Badge variant="outline" className={cn(
                        "h-5 px-1 text-[10px] gap-0.5 border-none bg-transparent",
                        kpis.comparison.occupancyDiff >= 0 ? "text-green-400" : "text-primary"
                      )}>
                        {kpis.comparison.occupancyDiff >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                        {Math.abs(kpis.comparison.occupancyDiff).toFixed(1)}%
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">vs anterior</span>
                    </div>
                  </div>
                  <div className="h-10 w-10 sm:h-12 sm:w-12 rounded-xl bg-cyan-500/20 flex items-center justify-center flex-shrink-0">
                    <Factory className="h-5 w-5 sm:h-6 sm:w-6 text-cyan-400" />
                  </div>
                </div>
                <div className="mt-3">{configButton('occupancyRate')}</div>
                <div className="relative mt-3">
                  <Progress value={kpis.averageOccupancy} className="h-2 [&>div]:bg-cyan-500" />
                  <div className="absolute top-[-4px] w-[2px] h-4 bg-foreground/20" style={{ left: `${kpis.targets.occupancyRate}%` }} title={`Meta: ${kpis.targets.occupancyRate}%`} />
                </div>
              </CardContent>
            </Card>
          </KPITooltip>
        )}

        {visibleKPIs.loss && (
          <KPITooltip {...KPI_DEFINITIONS.lossRate}>
            <Card
              className="glass-card hover-scale group cursor-pointer"
              onClick={() => handleDrillDown('TAXA DE PERDA', 'lost')}
            >
              {/* nested-interactive: os cards contem o botao "Configurar
                  indicador", entao o card nao pode ser role="button". */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleDrillDown('TAXA DE PERDA', 'lost'); }}
                aria-label="Abrir detalhamento do Índice de Perdas"
                className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-20 focus:rounded-md focus:bg-background focus:px-2 focus:py-1 focus:text-xs focus:shadow"
              >
                Abrir detalhamento
              </button>
              <CardContent className="pt-4 sm:pt-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm text-muted-foreground">Índice de Perdas</p>
                    <p className={cn(
                      "text-2xl sm:text-3xl font-bold",
                      kpis.lossRate > 5 ? "text-primary" : kpis.lossRate > 2 ? "text-warning" : "text-green-400"
                    )}>
                      {formatarNumero(kpis.lossRate, 2)}%
                    </p>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <Badge variant="outline" className={cn(
                        "h-5 px-1 text-[10px] gap-0.5 border-none bg-transparent",
                        kpis.comparison.lossRateDiff <= 0 ? "text-green-400" : "text-primary"
                      )}>
                        {kpis.comparison.lossRateDiff <= 0 ? <TrendingDown className="h-3 w-3" /> : <TrendingUp className="h-3 w-3" />}
                        {formatarNumero(Math.abs(kpis.comparison.lossRateDiff), 2)}%
                      </Badge>
                      <span className="text-[10px] text-muted-foreground truncate">vs anterior</span>
                    </div>
                  </div>
                  <div className={cn(
                    "h-10 w-10 sm:h-12 sm:w-12 rounded-xl flex items-center justify-center flex-shrink-0",
                    kpis.lossRate > 5 ? "bg-primary/20" : kpis.lossRate > 2 ? "bg-warning/20" : "bg-green-500/20"
                  )}>
                    {kpis.lossRate > 2 ? (
                      <TrendingDown className={cn("h-5 w-5 sm:h-6 sm:w-6", kpis.lossRate > 5 ? "text-primary" : "text-warning")} />
                    ) : (
                      <TrendingUp className="h-5 w-5 sm:h-6 sm:w-6 text-green-400" />
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          </KPITooltip>
        )}

        {visibleKPIs.delayed && (
          <Card className="glass-card hover-scale">
            <CardContent className="pt-4 sm:pt-6">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm text-muted-foreground">Jobs Atrasados</p>
                  <p className={cn(
                    "text-2xl sm:text-3xl font-bold",
                    kpis.delayedJobs > 0 ? "text-primary" : "text-green-400"
                  )}>
                    {kpis.delayedJobs}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">requerem atenção</p>
                </div>
                <div className={cn(
                  "h-10 w-10 sm:h-12 sm:w-12 rounded-xl flex items-center justify-center flex-shrink-0",
                  kpis.delayedJobs > 0 ? "bg-primary/20" : "bg-green-500/20"
                )}>
                  <AlertTriangle className={cn("h-5 w-5 sm:h-6 sm:w-6", kpis.delayedJobs > 0 ? "text-primary" : "text-green-400")} />
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Performance Evolution (Historical) */}
      <Card className="glass-card">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-lg flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-green-400" />
                Histórico de Performance
              </CardTitle>
              <CardDescription>Evolução semanal de eficiência e produtividade</CardDescription>
            </div>
            <Badge variant="outline" className="text-xs font-mono">LIVE TRACKING</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="h-[300px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={kpis.performanceHistory}>
                <defs>
                  <linearGradient id="colorEff" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorProd" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} />
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px'
                  }}
                />
                <Area type="monotone" dataKey="efficiency" stroke="#10B981" fillOpacity={1} fill="url(#colorEff)" name="Eficiência (%)" />
                <Area type="monotone" dataKey="productivity" stroke="#06B6D4" fillOpacity={1} fill="url(#colorProd)" name="Produtividade (peças)" />
                <Area
                  type="step"
                  dataKey={() => 85}
                  stroke="#94a3b8"
                  strokeDasharray="5 5"
                  fill="none"
                  name="Meta Eficiência (85%)"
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
                <caption className="sr-only">Eficiencia e produtividade por dia</caption>
                <thead>
                  <tr className="text-left text-muted-foreground uppercase">
                    <th scope="col" className="py-1">Data</th>
                    <th scope="col" className="py-1 text-right">Eficiência (%)</th>
                    <th scope="col" className="py-1 text-right">Produtividade (peças)</th>
                  </tr>
                </thead>
                <tbody>
                  {(kpis.performanceHistory ?? []).map((h) => (
                    <tr key={`tab-${h.date}`} className="border-t border-white/5">
                      <th scope="row" className="py-1 text-left font-bold">{h.date}</th>
                      <td className="py-1 text-right">{h.efficiency.toFixed(1)}</td>
                      <td className="py-1 text-right">{h.productivity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Status Distribution */}
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Target className="h-5 w-5 text-purple-400" />
              Distribuição de Status
            </CardTitle>
          </CardHeader>
          <CardContent>
            {/* Cores por status: o aria-label em cada Cell viaja para o setor do
                Recharts (role="img"), que sem nome acessível cai em svg-img-alt. */}
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={85}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {statusData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.color}
                      aria-label={`${entry.name}: ${entry.value}`}
                    />
                  ))}
                </Pie>
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px'
                  }}
                />
                <Legend verticalAlign="bottom" height={36}/>
              </PieChart>
            </ResponsiveContainer>
            <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
              <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Ver dados em tabela
              </summary>
              <div className="overflow-x-auto px-3 pb-3">
                <table className="w-full text-[10px]">
                  <caption className="sr-only">OS por status</caption>
                  <thead>
                    <tr className="text-left text-muted-foreground uppercase">
                      <th scope="col" className="py-1">Status</th>
                      <th scope="col" className="py-1 text-right">OS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(statusData ?? []).map((d) => (
                      <tr key={`tab-${d.name}`} className="border-t border-white/5">
                        <th scope="row" className="py-1 text-left font-bold">{d.name}</th>
                        <td className="py-1 text-right">{d.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </CardContent>
        </Card>

        {/* Today Summary */}
        <Card className="glass-card border-primary/20">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Volume de Produção (Hoje)
            </CardTitle>
            <CardDescription>Resumo de jobs processados nas últimas 24h</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-muted/20 flex flex-col items-center justify-center text-center">
                <p className="text-3xl font-bold text-primary">{kpis.todayStats.scheduled}</p>
                <p className="text-sm text-muted-foreground font-medium">Agendados</p>
              </div>
              <div className="p-4 rounded-xl bg-cyan-500/10 flex flex-col items-center justify-center text-center">
                <p className="text-3xl font-bold text-cyan-400">{kpis.todayStats.inProgress}</p>
                <p className="text-sm text-muted-foreground font-medium">Em Produção</p>
              </div>
              <div className="p-4 rounded-xl bg-green-500/10 flex flex-col items-center justify-center text-center">
                <p className="text-3xl font-bold text-green-400">{kpis.todayStats.completed}</p>
                <p className="text-sm text-muted-foreground font-medium">Concluídos</p>
              </div>
              <div className="p-4 rounded-xl bg-primary/10 flex flex-col items-center justify-center text-center">
                <p className="text-3xl font-bold text-primary">{kpis.todayStats.delayed}</p>
                <p className="text-sm text-muted-foreground font-medium">Atrasados</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Predictive Insights */}
      <Card className="glass-card border-primary/30 bg-primary/5 overflow-hidden">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              <BrainCircuit className="h-5 w-5 text-primary animate-pulse" />
              Projeção de Performance (AI Insights)
            </CardTitle>
            <Badge variant="outline" className="bg-primary/10 text-primary border-primary/20 gap-1">
              <Sparkles className="h-3 w-3" />
              PREDICTIVE
            </Badge>
          </div>
          <CardDescription>Tendências baseadas no histórico recente e volume atual</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 h-[200px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={kpis.predictions}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="date" fontSize={10} axisLine={false} tickLine={false} />
                  <YAxis fontSize={10} axisLine={false} tickLine={false} />
                  <RechartsTooltip
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }}
                  />
                  <Bar dataKey="estimatedVolume" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Volume Estimado" />
                </BarChart>
              </ResponsiveContainer>
              <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
                <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                  Ver dados em tabela
                </summary>
                <div className="overflow-x-auto px-3 pb-3">
                  <table className="w-full text-[10px]">
                    <caption className="sr-only">Volume estimado por data</caption>
                    <thead>
                      <tr className="text-left text-muted-foreground uppercase">
                        <th scope="col" className="py-1">Data</th>
                        <th scope="col" className="py-1 text-right">Volume estimado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(kpis.predictions ?? []).map((pr) => (
                        <tr key={`tab-${pr.date}`} className="border-t border-white/5">
                          <th scope="row" className="py-1 text-left font-bold">{pr.date}</th>
                          <td className="py-1 text-right">{pr.estimatedVolume}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </div>
            <div className="space-y-4">
              <div className="p-3 rounded-xl bg-muted/20 border border-border/50">
                <div className="flex items-center gap-2 mb-2">
                  <Zap className="h-4 w-4 text-warning" />
                  <span className="text-xs font-bold uppercase tracking-wider">Insight da Semana</span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Projeção indica um aumento de {Math.abs(kpis.comparison.volumeDiff).toFixed(1)}% na demanda.
                  Recomendado revisar manutenção preventiva para evitar gargalos em {kpis.predictions[2]?.date || 'breve'}.
                </p>
              </div>
              <div className="flex items-center justify-between p-2">
                <span className="text-xs text-muted-foreground">Confiança do Modelo</span>
                {/* A.9.79: sem histórico de produção a confiança é 0 e a tela diz
                    isso, em vez de reservar 90% de confiança fictícia. */}
                <span className="text-xs font-bold">{((kpis.predictions[0]?.confidence ?? 0) * 100).toFixed(0)}%</span>
              </div>
              <Progress value={(kpis.predictions[0]?.confidence ?? 0) * 100} className="h-1" />
              {(!kpis.predictions[0]?.confidence) && (
                <p className="text-[10px] text-muted-foreground">
                  Sem histórico concluído suficiente no período — a projeção repete a média e não tem confiança estatística.
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={editingTarget !== null} onOpenChange={(open) => { if (!open) closeTargetDialog(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Configurar indicador</DialogTitle>
            <DialogDescription>
              {editingTarget ? `Defina a meta de ${targetLabel[editingTarget]}. O valor vale para todo o painel e alimenta os alertas de desvio.` : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="kpi-target-value" className="text-sm font-medium">
              Meta (%)
            </label>
            <Input
              id="kpi-target-value"
              type="number"
              min={0}
              max={100}
              step={0.1}
              inputMode="decimal"
              value={targetValue}
              onChange={(event) => { setTargetValue(event.target.value); setTargetError(null); }}
              onKeyDown={(event) => { if (event.key === 'Enter') saveTarget(); }}
            />
            {targetError && <p className="text-xs text-destructive">{targetError}</p>}
            {editingTarget && (
              <p className="text-xs text-muted-foreground">
                Valor atual: {kpis.targets[editingTarget]}%
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeTargetDialog}>Cancelar</Button>
            <Button onClick={saveTarget}>Salvar meta</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export const KPIOverviewTab = memo(KPIOverviewTabComponent);
