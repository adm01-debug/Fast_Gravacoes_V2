import { useMemo, useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { MainLayout } from '@/components/layout/MainLayout';
import { EmptyState } from '@/components/ui/empty-state';
import { useKPIs } from '@/features/analytics/hooks/useKPIs';
import { useOEE } from '@/features/production';
import { useSchedulingData } from '@/features/jobs';
import { useOperators } from '@/features/production';
import { useOperatorMachines } from '@/features/production';
import { Breadcrumbs } from '@/components/navigation/Breadcrumbs';
import { BILoadingSkeleton } from '@/features/analytics/components/bi/BILoadingSkeleton';
import { BIPeriodFilters } from '@/features/analytics/components/bi/BIPeriodFilters';
import { BIHeader } from '@/features/analytics/components/bi/BIHeader';
import { FuturisticBI } from '@/features/analytics/components/bi/FuturisticBI';
import { BINormalView } from '@/features/analytics/components/bi/BINormalView';
import { BIComparisonView, ComparisonKPICard } from '@/features/analytics/components/bi/BIComparisonView';
import { DrillDownDialog } from '@/features/analytics/components/bi/drilldown/DrillDownDialog';
import { BIJob, BIMetrics as BIMetricsTyped } from '@/features/analytics/components/bi/types';
import { useToast } from '@/hooks/use-toast';
import { ClipboardList, Package, AlertTriangle, Target } from 'lucide-react';
import { sanitizeCsvCell } from '@/lib/csvSafety';
import { format, subDays, startOfDay, endOfDay, isWithinInterval, parseISO, differenceInDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';

type PeriodFilter = '7d' | '30d' | '90d' | 'custom';
interface DateRange { from: Date; to: Date; }

import { PIE_COLORS, buildStudioOptions, getStudioTechniqueIds } from '@/constants/biConstants';
import { jobEfficiencyLabel } from '@/features/analytics/lib/biJobEfficiency';
import { formatarNumero } from '@/lib/format';



export default function BIDashboard() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('30d');
  const [customRange, setCustomRange] = useState<DateRange>({ from: subDays(new Date(), 30), to: new Date() });
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [comparisonMode, setComparisonMode] = useState(false);
  const [periodFilter2, setPeriodFilter2] = useState<PeriodFilter>('30d');
  const [customRange2, setCustomRange2] = useState<DateRange>({ from: subDays(new Date(), 60), to: subDays(new Date(), 31) });
  const [isCalendarOpen2, setIsCalendarOpen2] = useState(false);
  const [viewMode] = useState<'futuristic' | 'classic'>('futuristic');
  const [studioFilter, setStudioFilter] = useState<string>('all');
  const [collaboratorFilter, setCollaboratorFilter] = useState<string>('all');
  const [machineFilter, setMachineFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [drillDownOpen, setDrillDownOpen] = useState(false);
  const [drillDownTitle, setDrillDownTitle] = useState('');
  const [drillDownJobs, setDrillDownJobs] = useState<BIJob[]>([]);

  const periodDays = useMemo(() => {
    if (periodFilter === 'custom') return differenceInDays(customRange.to, customRange.from) || 30;
    return periodFilter === '7d' ? 7 : periodFilter === '90d' ? 90 : 30;
  }, [periodFilter, customRange]);

  const { data: kpis, isLoading: kpisLoading, error: kpisError } = useKPIs();
  const { data: oeeData, isLoading: oeeLoading, error: oeeError } = useOEE(periodDays);
  const { jobs, machines, techniques, isLoading: schedulingLoading, error: schedulingError } = useSchedulingData();
  const { data: operators } = useOperators();
  const { assignments } = useOperatorMachines();
  const isLoading = kpisLoading || oeeLoading || schedulingLoading;

  const dateRange = useMemo((): DateRange => {
    if (periodFilter === 'custom') return customRange;
    const days = periodFilter === '7d' ? 7 : periodFilter === '90d' ? 90 : 30;
    return { from: subDays(new Date(), days), to: new Date() };
  }, [periodFilter, customRange]);

  const dateRange2 = useMemo((): DateRange => {
    if (periodFilter2 === 'custom') return customRange2;
    const days = periodFilter2 === '7d' ? 7 : periodFilter2 === '90d' ? 90 : 30;
    const endDate = subDays(dateRange.from, 1);
    return { from: subDays(endDate, days), to: endDate };
  }, [periodFilter2, customRange2, dateRange.from]);

  const calculatePeriodMetrics = useCallback((range: DateRange): BIMetricsTyped | null => {
    if (!jobs || !machines || !techniques) return null;
    let filteredJobs = jobs.filter(j => {
      if (!j.created_at) return false;
      try { return isWithinInterval(parseISO(j.created_at), { start: startOfDay(range.from), end: endOfDay(range.to) }); }
      catch { return false; }
    });

    if (machineFilter !== 'all') {
      filteredJobs = filteredJobs.filter(j => j.machine_id === machineFilter);
    }

    const busca = searchTerm.trim().toLowerCase();
    if (busca) {
      filteredJobs = filteredJobs.filter(j =>
        [j.order_number, j.product, j.client]
          .some((campo) => String(campo ?? '').toLowerCase().includes(busca)),
      );
    }

    if (collaboratorFilter !== 'all') {
      const assignedMachineIds = assignments
        ?.filter(a => a.operator_id === collaboratorFilter)
        .map(a => a.machine_id) || [];
      filteredJobs = filteredJobs.filter(j => j.machine_id && assignedMachineIds.includes(j.machine_id));
    }

    if (studioFilter !== 'all') {
      // O segmento é o próprio id da técnica (`jobs.technique_id`), tirado do
      // cadastro em `buildStudioOptions` — antes o de-para listava ids que não
      // existiam em `public.techniques` e o filtro deixava a tela vazia.
      const allowedTechniques = getStudioTechniqueIds(studioFilter, techniques);
      filteredJobs = filteredJobs.filter(j => j.technique_id && allowedTechniques.includes(j.technique_id));
    }

    const statusDistribution = [
      { name: 'Finalizados', value: filteredJobs.filter(j => j.status === 'finished').length, color: PIE_COLORS[0] },
      { name: 'Em Produção', value: filteredJobs.filter(j => j.status === 'production').length, color: PIE_COLORS[1] },
      { name: 'Agendados', value: filteredJobs.filter(j => j.status === 'scheduled').length, color: PIE_COLORS[2] },
      { name: 'Na Fila', value: filteredJobs.filter(j => j.status === 'queue').length, color: PIE_COLORS[3] },
      { name: 'Atrasados', value: filteredJobs.filter(j => j.status === 'delayed').length, color: PIE_COLORS[4] },
    ].filter(s => s.value > 0);

    const trendDays = Math.min(differenceInDays(range.to, range.from), 30);
    const dailyTrend = [];
    for (let i = trendDays - 1; i >= 0; i--) {
      const date = subDays(range.to, i);
      const dayJobs = filteredJobs.filter(j => {
        if (!j.actual_end_time) return false;
        try { return isWithinInterval(parseISO(j.actual_end_time), { start: startOfDay(date), end: endOfDay(date) }); }
        catch { return false; }
      });
      // Null produced_quantity means "not recorded" — not "fully produced".
      const produced = dayJobs.reduce((sum, j) => sum + (j.produced_quantity ?? 0), 0);
      const lost = dayJobs.reduce((sum, j) => sum + (j.lost_pieces ?? 0), 0);
      dailyTrend.push({
        date: format(date, 'dd/MM', { locale: ptBR }),
        fullDate: format(date, 'dd MMM', { locale: ptBR }),
        jobs: dayJobs.length,
        produced,
        lost,
        efficiency: produced > 0 ? Math.max(0, (produced - lost) / produced * 100) : 0,
      });
    }

    const techniquePerformance = techniques.map(tech => {
      const techJobs = filteredJobs.filter(j => j.technique_id === tech.id && j.status === 'finished');
      const totalProduced = techJobs.reduce((sum, j) => sum + (j.produced_quantity ?? 0), 0);
      const totalLost = techJobs.reduce((sum, j) => sum + (j.lost_pieces ?? 0), 0);
      return {
        id: tech.id, name: tech.short_name || tech.name, jobs: techJobs.length,
        produced: totalProduced, lost: totalLost, machines: machines.filter(m => m.technique_id === tech.id).length,
        quality: totalProduced > 0 ? Math.max(0, (totalProduced - totalLost) / totalProduced * 100) : 100, color: tech.color,
      };
    }).filter(t => t.jobs > 0).sort((a, b) => b.produced - a.produced);

    const machineUtilization = machines.map(machine => {
      const machineJobs = filteredJobs.filter(j => j.machine_id === machine.id);
      const completedJobs = machineJobs.filter(j => j.status === 'finished');
      const technique = techniques.find(t => t.id === machine.technique_id);
      return {
        machine: machine.code || machine.name,
        technique: technique?.short_name || technique?.name || '',
        totalJobs: machineJobs.length, 
        completedJobs: completedJobs.length,
        utilization: machineJobs.length > 0 ? (completedJobs.length / machineJobs.length * 100) : 0,
        value: machineJobs.length > 0 ? (completedJobs.length / machineJobs.length * 100) : 0
      };
    }).filter(m => m.totalJobs > 0).sort((a, b) => b.utilization - a.utilization);

    const periodCompletedJobs = filteredJobs.filter(j => j.status === 'finished').length;
    const periodCompletedPieces = filteredJobs.filter(j => j.status === 'finished').reduce((sum, j) => sum + (j.produced_quantity ?? 0), 0);
    const periodLostPieces = filteredJobs.reduce((sum, j) => sum + (j.lost_pieces ?? 0), 0);
    const totalAttempted = periodCompletedPieces + periodLostPieces;
    const periodLossRate = totalAttempted > 0 ? (periodLostPieces / totalAttempted) * 100 : 0;

    return {
      totalJobs: filteredJobs.length,
      completedJobs: periodCompletedJobs,
      delayedJobs: filteredJobs.filter(j => j.status === 'delayed').length,
      totalPieces: filteredJobs.reduce((sum, j) => sum + (j.quantity || 0), 0),
      completedPieces: periodCompletedPieces,
      lostPieces: periodLostPieces,
      statusDistribution, 
      dailyTrend, 
      techniquePerformance,
      machineUtilization: machineUtilization.slice(0, 10),
      periodJobs: filteredJobs.length, 
      // Rendimento calculado do que foi registrado na OS. O '95%' fixo que
      // ficava aqui vazava para o CSV exportado (useBIExport) como se fosse medição.
      periodJobsList: filteredJobs.map(j => ({ ...j, efficiency: jobEfficiencyLabel(j) } as BIJob)),
      periodCompletedJobs, 
      periodCompletedPieces,
      periodLostPieces, 
      periodLossRate,
      toDoJobs: filteredJobs.filter(j => j.status === 'scheduled' || j.status === 'queue').length,
      activeMachines: machines.filter(m => m.is_active).length, 
      activeTechniques: techniques.length,
    };
  }, [jobs, machines, techniques, machineFilter, collaboratorFilter, assignments, studioFilter, searchTerm]);

  const biMetrics = useMemo(() => {
    if (!jobs || !machines || !techniques || !kpis || !oeeData) return null;
    const metrics = calculatePeriodMetrics(dateRange);
    if (!metrics) return null;
    const halfPeriod = subDays(dateRange.from, differenceInDays(dateRange.to, dateRange.from));
    const prevPeriodJobs = jobs.filter(j => {
      if (!j.created_at) return false;
      try { return isWithinInterval(parseISO(j.created_at), { start: startOfDay(halfPeriod), end: endOfDay(subDays(dateRange.from, 1)) }); }
      catch { return false; }
    });
    const productionTrend = metrics.periodJobs > prevPeriodJobs.length ? 'up' : metrics.periodJobs < prevPeriodJobs.length ? 'down' : 'neutral';
    const trendPercentage = prevPeriodJobs.length > 0 ? Math.abs(((metrics.periodJobs - prevPeriodJobs.length) / prevPeriodJobs.length) * 100).toFixed(0) : '0';
    return { ...metrics, productionTrend, trendPercentage };
  }, [jobs, machines, techniques, kpis, oeeData, dateRange, calculatePeriodMetrics]);

  const biMetrics2 = useMemo(() => {
    if (!comparisonMode || !jobs || !machines || !techniques) return null;
    return calculatePeriodMetrics(dateRange2);
  }, [comparisonMode, jobs, machines, techniques, dateRange2, calculatePeriodMetrics]);

  const handleDrillDown = useCallback((title: string, jobs: BIJob[]) => {
    setDrillDownTitle(title);
    setDrillDownJobs(jobs);
    setDrillDownOpen(true);
  }, []);

  const handleExport = useCallback(async (formatType: 'csv' | 'pdf') => {
    if (!drillDownJobs.length) {
      toast({ title: 'Nada para exportar', description: 'A seleção atual não tem ordens.', variant: 'destructive' });
      return;
    }

    const headers = ['OS', 'Produto', 'Status', 'Qtd', 'Perdas', 'Eficiência'];
    const quote = (value: string) => `"${sanitizeCsvCell(value).replace(/"/g, '""')}"`;
    const rows = drillDownJobs.map((job) => [
      quote(String(job.order_number ?? '')),
      quote(String(job.product ?? '')),
      quote(String(job.status ?? '')),
      String(job.quantity ?? 0),
      String(job.lost_pieces ?? 0),
      quote(String(job.efficiency ?? '')),
    ]);

    const stamp = format(new Date(), 'yyyy-MM-dd_HHmm');
    const slug = (drillDownTitle || 'Detalhamento')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .slice(0, 60);
    const baseName = `BI_${slug}_${stamp}`;

    if (formatType === 'pdf') {
      const { jsPDF } = await import('jspdf');
      await import('jspdf-autotable');
      const doc = new jsPDF() as InstanceType<typeof jsPDF> & { autoTable: (options: Record<string, unknown>) => void };
      doc.text(drillDownTitle || 'Detalhamento BI', 14, 15);
      doc.setFontSize(10);
      doc.text(`Gerado em: ${format(new Date(), 'dd/MM/yyyy HH:mm')}`, 14, 22);
      doc.autoTable({ startY: 30, head: [headers], body: rows, theme: 'grid' });
      doc.save(`${baseName}.pdf`);
    } else {
      const csv = [headers.join(';'), ...rows.map((row) => row.join(';'))].join('\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.download = `${baseName}.csv`;
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }

    toast({ title: 'Exportação concluída', description: `${drillDownJobs.length} ordem(ns) em ${formatType.toUpperCase()}.` });
  }, [drillDownJobs, drillDownTitle, toast]);

  // Etapa 166: antes disso, falha de leitura caia no esqueleto de carregamento
  // para sempre — a tela parecia estar esperando dado que nunca chegaria.
  if (kpisError || oeeError || schedulingError) {
    return (
      <MainLayout>
        <div className="p-4 sm:p-6 lg:p-8">
          <EmptyState
            variant="error"
            titleAs="h1"
            title="Não foi possível carregar os indicadores"
            description="A leitura das ordens, dos indicadores de produção e da OEE falhou, então os números deste painel não representam o período. Nada foi alterado: tente novamente."
            action={{ label: 'Tentar novamente', onClick: () => void queryClient.invalidateQueries() }}
          />
        </div>
      </MainLayout>
    );
  }

  if (isLoading || !biMetrics || !kpis || !oeeData) {
    return (
      <MainLayout>
        <div className="p-6 space-y-6">
          <BILoadingSkeleton />
        </div>
      </MainLayout>
    );
  }

  const getPeriodLabel = (filter: string = periodFilter, range: { from: Date; to: Date } = customRange) => {
    if (filter === 'custom') return `${format(range.from, 'dd/MM/yyyy')} - ${format(range.to, 'dd/MM/yyyy')}`;
    return filter === '7d' ? 'Últimos 7 dias' : filter === '90d' ? 'Últimos 90 dias' : 'Últimos 30 dias';
  }
  // Variacao percentual entre os dois periodos: protegida contra base zero,
  // que antes devolveria Infinity e a tabela mostraria "Infinity%".
  const getComparisonDelta = (valorA: number, valorB: number) => {
    if (valorA === 0) {
      if (valorB === 0) return { delta: 0, trend: 'neutral' as const };
      return { delta: 100, trend: 'up' as const };
    }
    const delta = ((valorB - valorA) / Math.abs(valorA)) * 100;
    const trend = delta > 0.01 ? 'up' : delta < -0.01 ? 'down' : 'neutral';
    return { delta, trend: trend as 'up' | 'down' | 'neutral' };
  };

  return (
    <MainLayout>
      <div className="p-6 space-y-8" id="bi-dashboard-content">
        <Breadcrumbs />
        <BIHeader comparisonMode={comparisonMode} setComparisonMode={setComparisonMode} onNavigate={navigate} />
        
        <BIPeriodFilters
          periodFilter={periodFilter} setPeriodFilter={setPeriodFilter}
          customRange={customRange} setCustomRange={setCustomRange}
          isCalendarOpen={isCalendarOpen} setIsCalendarOpen={setIsCalendarOpen}
          periodLabel={getPeriodLabel()} periodJobs={biMetrics.periodJobs}
          comparisonMode={comparisonMode}
          periodFilter2={periodFilter2} setPeriodFilter2={setPeriodFilter2}
          customRange2={customRange2} setCustomRange2={setCustomRange2}
          isCalendarOpen2={isCalendarOpen2} setIsCalendarOpen2={setIsCalendarOpen2}
          periodLabel2={getPeriodLabel(periodFilter2, customRange2)} periodJobs2={biMetrics2?.periodJobs ?? 0}
          studioFilter={studioFilter} setStudioFilter={setStudioFilter}
          collaboratorFilter={collaboratorFilter} setCollaboratorFilter={setCollaboratorFilter}
          machineFilter={machineFilter} setMachineFilter={setMachineFilter}
          searchTerm={searchTerm} setSearchTerm={setSearchTerm}
          studios={buildStudioOptions(techniques)}
          collaborators={(operators || []).map((o) => ({ id: o.user_id, name: o.full_name || 'Sem nome' }))}
          machines={machines.map(m => ({ id: m.id, name: m.name }))}
        />

        {comparisonMode && biMetrics2 && (
          <div className="space-y-6 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <ComparisonKPICard title="OS no Período" value1={biMetrics.periodJobs} value2={biMetrics2.periodJobs} icon={ClipboardList} />
              <ComparisonKPICard title="Peças Produzidas" value1={biMetrics.periodCompletedPieces} value2={biMetrics2.periodCompletedPieces} icon={Package} />
              <ComparisonKPICard title="Peças Perdidas" value1={biMetrics.periodLostPieces} value2={biMetrics2.periodLostPieces} icon={AlertTriangle} higherIsBetter={false} />
              <ComparisonKPICard
                title="Taxa de Perda"
                value1={biMetrics.periodLossRate}
                value2={biMetrics2.periodLossRate}
                icon={Target}
                format={(v) => `${formatarNumero(v, 2)}%`}
                higherIsBetter={false}
              />
            </div>
            <BIComparisonView
              biMetrics={biMetrics}
              biMetrics2={biMetrics2}
              getPeriodLabel={getPeriodLabel}
              periodFilter2={periodFilter2}
              customRange2={customRange2}
              getComparisonDelta={getComparisonDelta}
              ComparisonKPICard={ComparisonKPICard}
            />
          </div>
        )}

        {viewMode === 'futuristic' ? (
          <FuturisticBI 
            biMetrics={biMetrics} 
            kpis={kpis} 
            oeeData={oeeData} 
            isLoading={isLoading} 
          />
        ) : (
          <BINormalView
            biMetrics={biMetrics}
            kpis={kpis}
            oeeData={oeeData}
            getPeriodLabel={getPeriodLabel}
            onDrillDown={handleDrillDown}
          />
        )}

        <DrillDownDialog
          open={drillDownOpen}
          onOpenChange={setDrillDownOpen}
          title={drillDownTitle}
          jobs={drillDownJobs as unknown as Parameters<typeof DrillDownDialog>[0]['jobs']}
          onExport={handleExport}
        />
      </div>
    </MainLayout>
  );
}
