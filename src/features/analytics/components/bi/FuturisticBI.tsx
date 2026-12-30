import { useNavFeedback } from '@/hooks/useNavFeedback';
import { useMemo, useState, useCallback, Suspense } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  TrendingUp, Activity, Gauge, 
  PieChart, 
  ShieldAlert, Zap, Package, RefreshCcw} from 'lucide-react';
import {
  AreaChart, Area, PieChart as RechartsPieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, Radar, Legend
} from '@/lib/recharts';

import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useNavigate } from 'react-router-dom';
import { DrillDownDialog } from './drilldown/DrillDownDialog';
import { LossesTable } from './losses/LossesTable';
import { DelaysAnalysis } from './delays/DelaysAnalysis';
import { FuturisticStatCard } from './FuturisticStatCard';
import { useBIExport } from '@/features/admin';
import { BITooltip } from './BITooltip';
import { BIEmptyState } from './BIEmptyState';
import { BILoadingSkeleton } from './BILoadingSkeleton';
const BIAIInsights = lazyWithRetry(() => import('./BIAIInsights').then(m => ({ default: m.BIAIInsights })));
import { BIPredictiveROI } from './BIPredictiveROI';
import { CHART_COLORS, GRADIENTS } from '@/constants/biConstants';
import { jobEfficiencyLabel } from '@/features/analytics/lib/biJobEfficiency';

import { BIJob, BIMetrics, BIProps } from './types';
import { BIMetrics as BIPredictiveROIMetrics } from '@/features/analytics/types';
import { Job } from '@/types/job';
import { formatarNumero } from '@/lib/format';

type MachineUtil = NonNullable<BIMetrics['machineUtilization']>[number];
type StatusSlice = BIMetrics['statusDistribution'][number];

export function FuturisticBI({ biMetrics, kpis, oeeData, isLoading }: BIProps) {
  const navigate = useNavigate();
  // A.18.73: o toque que troca de tela responde antes da rota montar.
  const { avancar: avancarImediato } = useNavFeedback();
  const { handleExport: baseHandleExport } = useBIExport(biMetrics);

  const jobsWithLosses = useMemo(() => {
    if (!biMetrics.periodJobsList) return [];
    return (biMetrics.periodJobsList as BIJob[])
      .filter((j: BIJob) => (j.lost_pieces || 0) > 0)
      .sort((a: BIJob, b: BIJob) => (b.lost_pieces || 0) - (a.lost_pieces || 0))
      .slice(0, 10);
  }, [biMetrics.periodJobsList]);

  const delayedJobsList = useMemo(() => {
    if (!biMetrics.periodJobsList) return [];
    return (biMetrics.periodJobsList as BIJob[])
      .filter((j: BIJob) => j.status === 'delayed')
      .slice(0, 10);
  }, [biMetrics.periodJobsList]);

  // Causa raiz dos atrasos a partir dos campos reais da OS atrasada (nao ha
  // coluna de motivo em `jobs`): cada OS cai em um unico balde, na ordem
  // abaixo, e o valor e a fatia percentual sobre os atrasos do periodo.
  const delayRootCauses = useMemo(() => {
    const total = delayedJobsList.length;
    if (total === 0) return [];
    const buckets = [
      { label: 'Máquina sem alocação', color: CHART_COLORS.primary, match: (j: BIJob) => !j.machine_id },
      { label: 'Material / refugo', color: CHART_COLORS.purple, match: (j: BIJob) => (j.lost_pieces || 0) > 0 },
      { label: 'Sem responsável', color: CHART_COLORS.cyan, match: (j: BIJob) => !j.operator_id },
    ];
    const counts = buckets.map(() => 0);
    let outros = 0;
    delayedJobsList.forEach((job) => {
      const idx = buckets.findIndex((b) => b.match(job));
      if (idx === -1) outros += 1;
      else counts[idx] += 1;
    });
    const rows = buckets.map((b, i) => ({
      label: b.label,
      value: Math.round((counts[i] / total) * 100),
      color: b.color,
    }));
    rows.push({ label: 'Fluxo / sequenciamento', value: Math.round((outros / total) * 100), color: CHART_COLORS.primary });
    return rows.filter((r) => r.value > 0);
  }, [delayedJobsList]);

  const handleExport = useCallback((format: 'csv' | 'pdf', type: string) => {
    baseHandleExport(format, type, { jobsWithLosses, delayedJobsList });
  }, [baseHandleExport, jobsWithLosses, delayedJobsList]);

  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownTitle, setDrillDownTitle] = useState('');
  const [drillDownJobs, setDrillDownJobs] = useState<Job[]>([]);
  const [visibleSeries, setVisibleSeries] = useState<Record<string, boolean>>({ produced: true, lost: true });

  const toggleSeries = (key: string) => {
    setVisibleSeries(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleDrillDown = (title: string, segment: string) => {
    setDrillDownTitle(title);
    if (biMetrics.periodJobsList) {
      const filtered = (biMetrics.periodJobsList as BIJob[]).filter((j: BIJob) => {
        if (segment === 'all') return true;
        const s = segment.toLowerCase();
        return (
          j.status === s ||
          j.machine_id === segment ||
          j.technique_id === segment ||
          (s === 'lost' && (j.lost_pieces || 0) > 0) ||
          (s === 'delayed' && j.status === 'delayed') ||
          (s === 'revenue' && j.status === 'finished') ||
          (s === 'queue' && (j.status === 'scheduled' || j.status === 'queue')) ||
          (s === 'production' && j.status === 'production') ||
          // O segmento é o `techniques.id` (`laser`, `uv`, `bordado`…); comparar
          // por substring maiúscula nunca casava com o slug do banco.
          (segment !== 'all' && j.technique_id === segment)
        );
      }).map((j: BIJob) => {
        return {
          ...j,
          order_number: j.order_number || `OS-${j.id.slice(0, 5)}`,
          product: j.product_name || 'Produto',
          produced_quantity: j.produced_quantity || 0,
          lost_pieces: j.lost_pieces || 0,
          // Mesma definicao do grafico diario e do desempenho por tecnica:
          // pecas boas sobre pecas produzidas. A formula antiga usava a
          // quantidade pedida como base quando nada havia sido produzido, e
          // por isso mostrava 100% para OS sem nenhum registro (etapa 071).
          efficiency: jobEfficiencyLabel(j)
        };
      });
      setDrillDownJobs(filtered as unknown as Job[]);
    } else {
      setDrillDownJobs([]);
    }
    setDrillDownOpen(true);
  };

  const studioData = useMemo(() => {
    if (!biMetrics.machineUtilization) return [];
    const machineGroups: Record<string, MachineUtil[]> = {};
    (biMetrics.machineUtilization || []).forEach((m: MachineUtil) => {
      // Agrupa pelo nome da própria técnica do cadastro. O de-para antigo
      // procurava 'Laser'/'UV' com maiúscula num valor que vem em minúsculo,
      // então tudo caía em "Studio Gamma".
      const studioName = m.technique || 'Sem técnica';
      if (!machineGroups[studioName]) machineGroups[studioName] = [];
      machineGroups[studioName].push(m);
    });
    const palette = [CHART_COLORS.primary, CHART_COLORS.purple, CHART_COLORS.cyan];
    return Object.entries(machineGroups).map(([name, machines]: [string, MachineUtil[]], idx: number) => {
      const totalJobs = (machines || []).reduce((sum: number, m: MachineUtil) => sum + (m.totalJobs || 0), 0);
      const avgUtilization = (machines || []).reduce((sum: number, m: MachineUtil) => sum + (m.utilization || 0), 0) / (machines?.length || 1);
      return {
        name,
        jobs: totalJobs,
        utilization: avgUtilization,
        // Cor por posição: as técnicas vêm do cadastro e podem ser trocadas sem
        // que o código precise saber os nomes.
        color: palette[idx % palette.length]
      };
    }).sort((a, b) => b.jobs - a.jobs);
  }, [biMetrics.machineUtilization]);

  const balanceMetrics = useMemo(() => {
    if (studioData.length < 2) return { score: 100, status: 'Equilibrado', color: 'text-success' };
    const values = studioData.map(s => s.jobs);
    const max = Math.max(...values);
    const min = Math.min(...values);
    const diff = max - min;
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const deviation = avg > 0 ? (diff / avg) * 100 : 0;
    let status = 'Equilibrado';
    let color = 'text-success';
    if (deviation > 50) { status = 'Desequilibrado'; color = 'text-destructive'; }
    else if (deviation > 25) { status = 'Atenção'; color = 'text-warning'; }
    return { score: Math.max(0, 100 - deviation), status, color, deviation };
  }, [studioData]);

  if (isLoading) {
    return (
      <div className="py-12 space-y-8">
        <BILoadingSkeleton />
      </div>
    );
  }

  if (!biMetrics.periodJobsList || biMetrics.periodJobsList.length === 0) {
    return (
      <div className="py-12 space-y-8">
        <BIEmptyState />
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-8">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <FuturisticStatCard
          title="Pedidos a Fazer"
          value={biMetrics.toDoJobs || 0}
          subtitle="Backlog de Ordens"
          icon={Package}
          gradient={GRADIENTS.purple}
          glowColor="purple"
          onExport={(format) => handleExport(format, 'Pedidos_A_Fazer')}
          onClick={() => handleDrillDown('PEDIDOS AGUARDANDO', 'queue')}
        />
        <FuturisticStatCard
          title="Em Produção"
          value={kpis.inProgressJobs}
          subtitle="Live Status"
          icon={Zap}
          gradient={GRADIENTS.success}
          glowColor="success"
          onExport={(format) => handleExport(format, 'Producao_Atual')}
          onClick={() => handleDrillDown('PEDIDOS EM PRODUÇÃO', 'production')}
        />
        <FuturisticStatCard
          title="Atrasos Críticos"
          value={kpis.delayedJobs}
          subtitle="Risco de Lead Time"
          icon={ShieldAlert}
          variant="danger"
          gradient={GRADIENTS.danger}
          glowColor="danger"
          onExport={(format) => handleExport(format, 'Atrasos_Criticos')}
          onClick={() => handleDrillDown('PEDIDOS ATRASADOS', 'delayed')}
        />
        <FuturisticStatCard
          title="Taxa de Perda"
          value={`${formatarNumero(biMetrics.periodLossRate, 2)}%`}
          subtitle="Quality Yield"
          icon={TrendingUp}
          gradient={GRADIENTS.primary}
          glowColor="primary"
          onExport={(format) => handleExport(format, 'Taxa_Perda')}
          onClick={() => handleDrillDown('TAXA DE PERDA', 'lost')}
        />
        <FuturisticStatCard
          title="Balanceamento"
          value={`${balanceMetrics.score.toFixed(0)}%`}
          subtitle={balanceMetrics.status}
          icon={RefreshCcw}
          variant={balanceMetrics.score < 70 ? 'danger' : balanceMetrics.score < 90 ? 'warning' : 'success'}
          gradient={balanceMetrics.score < 70 ? GRADIENTS.danger : balanceMetrics.score < 90 ? GRADIENTS.warning : GRADIENTS.success}
          glowColor={balanceMetrics.score < 70 ? 'danger' : balanceMetrics.score < 90 ? 'warning' : 'success'}
          onExport={(format) => handleExport(format, 'Load_Balancing')}
          /* A.18.73: o cartao e um componente (nao um elemento DOM); o feedback fica no clique. */
          onClick={() => (avancarImediato(), navigate('/admin/telemetria'))}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 bg-black/40 border-primary/20 backdrop-blur-xl group hover:border-primary/40 transition-all duration-500 overflow-hidden relative">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-3">
              <Activity className="h-5 w-5 text-primary" />
              <span className="text-title tracking-wider uppercase">Fluxo de Produção</span>
            </CardTitle>
            <div className="flex items-center gap-4 bg-white/5 px-3 py-1.5 rounded-full border border-white/10">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button onClick={() => toggleSeries('produced')} className={cn("flex items-center gap-2 transition-all", !visibleSeries.produced && "opacity-30 grayscale")}>
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CHART_COLORS.primary }} />
                    <span className="text-[10px] font-bold text-white/70">PRODUZIDO</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>Visibilidade Produção</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button onClick={() => toggleSeries('lost')} className={cn("flex items-center gap-2 transition-all", !visibleSeries.lost && "opacity-30 grayscale")}>
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CHART_COLORS.danger }} />
                    <span className="text-[10px] font-bold text-white/70">PERDAS</span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>Visibilidade Perdas</TooltipContent>
              </Tooltip>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={350}>
              <AreaChart data={biMetrics.dailyTrend}>
                <defs>
                  <linearGradient id="colorProduced" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS.primary} stopOpacity={0.6}/>
                    <stop offset="40%" stopColor={CHART_COLORS.primary} stopOpacity={0.2}/>
                    <stop offset="100%" stopColor={CHART_COLORS.primary} stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorLost" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS.danger} stopOpacity={0.6}/>
                    <stop offset="40%" stopColor={CHART_COLORS.danger} stopOpacity={0.2}/>
                    <stop offset="100%" stopColor={CHART_COLORS.danger} stopOpacity={0}/>
                  </linearGradient>
                  <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.03)" />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: 600 }}
                  dy={10}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'rgba(255,255,255,0.4)', fontSize: 10, fontWeight: 600 }}
                />
                <RechartsTooltip
                  content={<BITooltip showPercentage />}
                  cursor={{ stroke: 'rgba(14, 165, 233, 0.3)', strokeWidth: 1, strokeDasharray: '5 5' }}
                />
                {visibleSeries.produced && (
                  <Area
                    type="monotone"
                    dataKey="produced"
                    stroke={CHART_COLORS.primary}
                    strokeWidth={4}
                    fillOpacity={1}
                    fill="url(#colorProduced)"
                    animationDuration={2500}
                    strokeLinecap="round"
                    filter="url(#glow)"
                    activeDot={{ r: 8, stroke: CHART_COLORS.primary, strokeWidth: 3, fill: '#fff' }}
                  />
                )}
                {visibleSeries.lost && (
                  <Area
                    type="monotone"
                    dataKey="lost"
                    stroke={CHART_COLORS.danger}
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#colorLost)"
                    animationDuration={2500}
                    strokeLinecap="round"
                    filter="url(#glow)"
                    activeDot={{ r: 6, stroke: CHART_COLORS.danger, strokeWidth: 3, fill: '#fff' }}
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
{/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
            <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
              <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Ver dados em tabela
              </summary>
              <div className="overflow-x-auto px-3 pb-3">
                <table className="w-full text-[10px]">
                  <caption className="sr-only">Produzido e perdido por data</caption>
                  <thead>
                    <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Data</th><th scope="col" className="py-1 text-right">Produzido</th><th scope="col" className="py-1 text-right">Perdido</th></tr>
                  </thead>
                  <tbody>
                    {(biMetrics.dailyTrend || []).map((d) => (
                      <tr key={`tab-${d.date}`} className="border-t border-white/5">
                        <th scope="row" className="py-1 text-left font-bold">{d.date}</th>
                        <td className="py-1 text-right">{d.produced}</td>
                        <td className="py-1 text-right">{d.lost}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </CardContent>
        </Card>

        <Card className="bg-black/40 border-primary/20 backdrop-blur-xl group hover:border-primary/40 transition-all duration-500 overflow-hidden relative">
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              <PieChart className="h-5 w-5 text-primary" />
              <span className="text-title tracking-wider uppercase">Distribuição de Status</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <RechartsPieChart>
                <Pie data={biMetrics.statusDistribution} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">
                  {biMetrics.statusDistribution.map((entry: StatusSlice, index: number) => <Cell key={`cell-${index}`} fill={entry.color} />)}
                </Pie>
                <RechartsTooltip content={<BITooltip />} />
                <Legend layout="vertical" align="right" verticalAlign="middle" />
              </RechartsPieChart>
            </ResponsiveContainer>
{/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
            <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
              <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Ver dados em tabela
              </summary>
              <div className="overflow-x-auto px-3 pb-3">
                <table className="w-full text-[10px]">
                  <caption className="sr-only">Quantidade por status</caption>
                  <thead>
                    <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Status</th><th scope="col" className="py-1 text-right">Qtd</th></tr>
                  </thead>
                  <tbody>
                    {(biMetrics.statusDistribution || []).map((d) => (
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
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <LossesTable
            jobs={jobsWithLosses as unknown as Job[]}
            onExport={handleExport}
            onShowDetails={(job) => handleDrillDown(`PERDAS DETALHADAS: ${job.order_number || job.id}`, 'lost')}
          />
        </div>
        <Suspense fallback={<div className="h-full bg-black/20 animate-pulse rounded-2xl" />}>
          <BIAIInsights biMetrics={biMetrics} oeeData={oeeData} />
        </Suspense>
        <BIPredictiveROI biMetrics={biMetrics as unknown as BIPredictiveROIMetrics} oeeMedido={oeeData?.overallOEE} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <DelaysAnalysis
          delayedJobs={delayedJobsList as unknown as Job[]}
          rootCauses={delayRootCauses}
          onExport={handleExport}
        />
        <Card className="bg-black/40 border-primary/20 backdrop-blur-xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-3">
              <Gauge className="h-5 w-5 text-primary" />
              <span className="text-title tracking-wider uppercase">Eficiência Geral</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={[
                { subject: 'OEE', A: oeeData.overallOEE },
                { subject: 'Disp.', A: oeeData.overallAvailability },
                { subject: 'Perf.', A: oeeData.overallPerformance },
                { subject: 'Qual.', A: oeeData.overallQuality },
                { subject: 'Meta', A: 90 },
              ]}>
                <PolarGrid stroke="rgba(255,255,255,0.1)" />
                <PolarAngleAxis dataKey="subject" tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 12 }} />
                <Radar name="Atual" dataKey="A" stroke={CHART_COLORS.primary} fill={CHART_COLORS.primary} fillOpacity={0.6} />
                <RechartsTooltip content={<BITooltip />} />
              </RadarChart>
            </ResponsiveContainer>
{/* A.9.12: alternativa textual ao grafico para leitor de tela. */}
            <details className="mt-2 rounded-lg border border-primary/10 bg-background/40">
              <summary className="cursor-pointer px-3 py-2 text-[10px] font-black uppercase tracking-widest text-muted-foreground">
                Ver dados em tabela
              </summary>
              <div className="overflow-x-auto px-3 pb-3">
                <table className="w-full text-[10px]">
                  <caption className="sr-only">Indicadores por percentual</caption>
                  <thead>
                    <tr className="text-left text-muted-foreground uppercase"><th scope="col" className="py-1">Indicador</th><th scope="col" className="py-1 text-right">%</th></tr>
                  </thead>
                  <tbody>
                    {[
                      { subject: 'OEE', A: oeeData.overallOEE },
                      { subject: 'Disponibilidade', A: oeeData.overallAvailability },
                      { subject: 'Performance', A: oeeData.overallPerformance },
                      { subject: 'Qualidade', A: oeeData.overallQuality },
                      { subject: 'Meta', A: 90 },
                    ].map((d) => (
                      <tr key={`tab-${d.subject}`} className="border-t border-white/5">
                        <th scope="row" className="py-1 text-left font-bold">{d.subject}</th>
                        <td className="py-1 text-right">{Number(d.A).toFixed(1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </CardContent>
        </Card>
      </div>

      <Suspense fallback={<BILoadingSkeleton />}>
        <BIAIInsights biMetrics={biMetrics} oeeData={oeeData} />
      </Suspense>
      <DrillDownDialog open={drillDownOpen} onOpenChange={setDrillDownOpen} title={drillDownTitle} jobs={drillDownJobs} onExport={(format) => handleExport(format, `DrillDown_${drillDownTitle}`)} />
    </motion.div>
  );
}
