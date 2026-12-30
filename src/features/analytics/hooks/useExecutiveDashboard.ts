import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAllRows';
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  subMonths,
  format,
  differenceInMinutes,
  subDays,
  differenceInDays} from 'date-fns';
import type { Database } from '@/integrations/supabase/types';

type Job = Database['public']['Tables']['jobs']['Row'];
type Profile = Database['public']['Tables']['profiles']['Row'];
export type MetricaSaudeMaquina = Database['public']['Tables']['machine_health_metrics']['Row'];

export interface ExecutiveKPIs {
  // Production KPIs
  totalJobsCompleted: number;
  totalJobsInProgress: number;
  totalPiecesProduced: number;
  totalPiecesLost: number;
  productionEfficiency: number;
  averageCycleTime: number;

  // Machine KPIs
  totalMachines: number;
  activeMachines: number;
  machineUtilization: number;

  // Maintenance KPIs
  maintenanceCompleted: number;
  maintenancePending: number;
  averageDowntime: number;

  // Quality KPIs
  qualityRate: number;
  defectRate: number;

  // Trends & Comparisons
  trends: {
    production: number; // % change
    efficiency: number; // % change
    quality: number;    // % change
    utilization: number; // % change
  };

  productionTrend: { date: string; produced: number; target: number; prevProduced?: number }[];
  efficiencyTrend: { date: string; efficiency: number; prevEfficiency?: number }[];
  techniqueDistribution: { technique: string; count: number; color: string }[];
  topOperators: { name: string; produced: number; efficiency: number }[];
  // `oee` e null quando a maquina nao teve producao medida no periodo: o banco
  // grava NULL justamente para nao confundir ausencia de dado com 0% real.
  machinePerformance: { machine: string; utilization: number; oee: number | null; mtbf?: number | null; mttr?: number | null }[];
}

export interface DateRange {
  start: Date;
  end: Date;
  label: string;
}

export function useExecutiveDashboard(dateRange: DateRange, filters?: { machineId?: string; techniqueId?: string }) {
  return useQuery({
    queryKey: ['executive-dashboard', dateRange.start.toISOString(), dateRange.end.toISOString(), filters],
    queryFn: async (): Promise<ExecutiveKPIs> => {
      const startDate = dateRange.start.toISOString();
      const endDate = dateRange.end.toISOString();

      // Calculate previous period for comparison
      const duration = differenceInDays(dateRange.end, dateRange.start) + 1;
      const prevStartDate = subDays(dateRange.start, duration).toISOString();
      const prevEndDate = subDays(dateRange.end, duration).toISOString();

      // Fetch current period data
      const currentData = await fetchPeriodData(startDate, endDate, filters);
      // Fetch previous period data for comparison
      const prevData = await fetchPeriodData(prevStartDate, prevEndDate, filters);

      const { jobs, machines, techniques, healthMetrics, profiles } = currentData;
      const prevJobs = prevData.jobs;
      const { maintenance, maintenancePendentes } = currentData;

      // A.9.67/A.9.69: os três cartões de manutenção devolviam 0 fixo. Agora
      // saem de maintenance_records do período; os pendentes são os que ainda
      // não foram concluídos (qualquer data), para não esconder atraso antigo.
      const manutencoesConcluidas = maintenance.filter(r => Boolean(r.completed_at));

      // A.9.66: tempo médio de ciclo = (fim - início reais) dos jobs que
      // realmente rodaram. Duração dividida pelas peças boas dá minutos/peça,
      // que é o que o PDF do executivo imprime. Antes era 0 fixo.
      const jobsCronometrados = jobs.filter(j => j.actual_start_time && j.actual_end_time);
      const minutosTotaisCiclo = jobsCronometrados.reduce(
        (soma, j) => soma + Math.max(0, differenceInMinutes(new Date(j.actual_end_time ?? ''), new Date(j.actual_start_time ?? ''))),
        0,
      );
      const pecasCronometradas = jobsCronometrados.reduce((soma, j) => soma + (j.produced_quantity || 0), 0);
      const tempoMedioCiclo = pecasCronometradas > 0
        ? minutosTotaisCiclo / pecasCronometradas
        : (jobsCronometrados.length > 0 ? minutosTotaisCiclo / jobsCronometrados.length : 0);

      // Calculate Current KPIs
      const completedJobs = jobs.filter(j => j.status === 'finished');
      const inProgressJobs = jobs.filter(j => ['production', 'paused'].includes(j.status));
      const totalPiecesProduced = jobs.reduce((sum, j) => sum + (j.produced_quantity || 0), 0);
      const totalPiecesLost = jobs.reduce((sum, j) => sum + (j.lost_pieces || 0), 0);
      const totalQuantityTarget = jobs.reduce((sum, j) => sum + (j.quantity || 0), 0);

      const productionEfficiency = totalQuantityTarget > 0
        ? (totalPiecesProduced / totalQuantityTarget) * 100
        : 0;

      const qualityRate = (totalPiecesProduced + totalPiecesLost) > 0
        ? (totalPiecesProduced / (totalPiecesProduced + totalPiecesLost)) * 100
        : 100;

      const activeMachines = machines.filter(m => m.is_active).length;
      const machinesWithJobs = new Set(jobs.filter(j => j.machine_id).map(j => j.machine_id)).size;
      const machineUtilization = activeMachines > 0
        ? (machinesWithJobs / activeMachines) * 100
        : 0;

      // Calculate Trends (Comparisons)
      const calculateChange = (current: number, previous: number) => {
        if (previous === 0) return current > 0 ? 100 : 0;
        return ((current - previous) / previous) * 100;
      };

      const prevTotalPiecesProduced = prevJobs.reduce((sum, j) => sum + (j.produced_quantity || 0), 0);
      const prevTotalQuantityTarget = prevJobs.reduce((sum, j) => sum + (j.quantity || 0), 0);
      const prevProductionEfficiency = prevTotalQuantityTarget > 0 ? (prevTotalPiecesProduced / prevTotalQuantityTarget) * 100 : 0;

      const prevTotalPiecesLost = prevJobs.reduce((sum, j) => sum + (j.lost_pieces || 0), 0);
      const prevQualityRate = (prevTotalPiecesProduced + prevTotalPiecesLost) > 0
        ? (prevTotalPiecesProduced / (prevTotalPiecesProduced + prevTotalPiecesLost)) * 100
        : 100;

      const prevMachinesWithJobs = new Set(prevJobs.filter(j => j.machine_id).map(j => j.machine_id)).size;
      const prevMachineUtilization = activeMachines > 0 ? (prevMachinesWithJobs / activeMachines) * 100 : 0;

      // Trends
      const trends = {
        production: calculateChange(totalPiecesProduced, prevTotalPiecesProduced),
        efficiency: productionEfficiency - prevProductionEfficiency, // Use absolute change for percentages usually
        quality: qualityRate - prevQualityRate,
        utilization: machineUtilization - prevMachineUtilization,
      };

      // Charts and other data
      const productionTrend = calculateDailyTrend(jobs, prevJobs, dateRange);
      const efficiencyTrend = calculateEfficiencyTrend(jobs, prevJobs, dateRange);
      const techniqueDistribution = techniques.map(t => ({
        technique: t.short_name || t.name,
        count: jobs.filter(j => j.technique_id === t.id).length,
        color: t.color || '#8884d8',
      })).filter(t => t.count > 0);

      const topOperators = calculateTopOperators(completedJobs, profiles);
      // Period duration in minutes — denominator for time-based utilization.
      const periodMinutes = differenceInMinutes(dateRange.end, dateRange.start) || 1;
      const machinePerformance = machines
        .filter(m => m.is_active)
        .slice(0, 10)
        .map(m => {
          const machineJobs = jobs.filter(j => j.machine_id === m.id);
          const machineMetrics = healthMetrics.get(m.id);
          // Sum actual run-time for jobs that have both timestamps; fall back to
          // estimated_duration for jobs missing real timestamps.
          const runTimeMinutes = machineJobs.reduce((sum, j) => {
            if (j.actual_start_time && j.actual_end_time) {
              return sum + Math.max(0, differenceInMinutes(new Date(j.actual_end_time), new Date(j.actual_start_time)));
            }
            return sum + (j.estimated_duration || 0);
          }, 0);
          return {
            machine: m.code || m.name,
            utilization: Math.min(100, (runTimeMinutes / periodMinutes) * 100),
            oee: machineMetrics?.oee_score ?? null,
                      mtbf: machineMetrics?.avg_time_between_failures ?? null,
                      mttr: machineMetrics?.avg_repair_time ?? null,
          };
        });

      return {
        totalJobsCompleted: completedJobs.length,
        totalJobsInProgress: inProgressJobs.length,
        totalPiecesProduced,
        totalPiecesLost,
        productionEfficiency,
        averageCycleTime: tempoMedioCiclo,
        totalMachines: machines.length,
        activeMachines,
        machineUtilization,
        maintenanceCompleted: manutencoesConcluidas.length,
        maintenancePending: maintenancePendentes.length,
        averageDowntime: manutencoesConcluidas.length > 0
          ? manutencoesConcluidas.reduce((soma, r) => soma + (r.downtime_minutes ?? 0), 0) / manutencoesConcluidas.length
          : 0,
        qualityRate,
        defectRate: 100 - qualityRate,
        trends,
        productionTrend,
        efficiencyTrend,
        techniqueDistribution,
        topOperators,
        machinePerformance,
      };
    },
    staleTime: 60000,
  });
}

async function fetchPeriodData(startDate: string, endDate: string, filters?: { machineId?: string; techniqueId?: string }) {
  let jobsQuery = supabase.from('jobs').select('*').gte('created_at', startDate).lte('created_at', endDate).order('id');
  if (filters?.machineId) jobsQuery = jobsQuery.eq('machine_id', filters.machineId);
  if (filters?.techniqueId) jobsQuery = jobsQuery.eq('technique_id', filters.techniqueId);

  const maintenanceQuery = supabase.from('maintenance_records').select('*').gte('created_at', startDate).lte('created_at', endDate).order('id');
  // Pendentes não têm janela: uma manutenção atrasada de três meses continua
  // pendente hoje. Filtra no banco para não paginar o histórico inteiro.
  const maintenancePendingQuery = supabase
    .from('maintenance_records')
    .select('id, machine_id, started_at, status, completed_at')
    .is('completed_at', null)
    .order('id');

  // refresh_machine_health_metrics grava uma janela móvel (30 dias por padrão),
  // então cada máquina acumula um retrato por execução do cron. Antes vinha
  // sempre o mais recente (independente do período) e só 500 linhas, o que
  // mostrava o OEE do mês corrente em "Mês Passado" e podia omitir máquinas.
  // Agora o filtro é a janela que cruza o período pedido, paginado sem teto.
  const metricsQuery = supabase
    .from('machine_health_metrics')
    .select('*')
    .gte('period_end', startDate.slice(0, 10))
    .lte('period_start', endDate.slice(0, 10))
    .order('calculated_at', { ascending: false })
    .order('machine_id')
    .order('period_start');

  const [
    jobs,
    machinesRes,
    techniquesRes,
    maintenance,
    healthMetricsRes,
    profilesRes,
    maintenancePendentes
  ] = await Promise.all([
    // jobs e maintenance_records crescem sem teto: paginados para não
    // truncar em 1000 linhas (cap do PostgREST) e distorcer os KPIs.
    fetchAllRows((o, l) => jobsQuery.range(o, o + l - 1)),
    supabase.from('machines').select('*'),
    supabase.from('techniques').select('*'),
    // maintenance alimenta os KPIs de manutenção: isola a falha para não
    // derrubar a carga inteira (comportamento anterior era `data || []`).
    fetchAllRows((o, l) => maintenanceQuery.range(o, o + l - 1)).catch(() => []),
    fetchAllRows((o, l) => metricsQuery.range(o, o + l - 1)).catch(() => [] as MetricaSaudeMaquina[]),
    supabase.from('profiles').select('*'),
    fetchAllRows((o, l) => maintenancePendingQuery.range(o, o + l - 1)).catch(() => []),
  ]);

  return {
    jobs,
    machines: machinesRes.data || [],
    techniques: techniquesRes.data || [],
    maintenance,
    maintenancePendentes,
    healthMetrics: escolherRetratoDoPeriodo(healthMetricsRes, endDate),
    profiles: profilesRes.data || [],
  };
}

/**
 * Um retrato por máquina, o mais aderente ao período consultado: prioriza a
 * janela que contém o fim do período e, entre elas, a de fim mais próximo (e a
 * mais recente como desempate).
 */
export function escolherRetratoDoPeriodo(
  metricas: MetricaSaudeMaquina[],
  fimPeriodo: string,
): Map<string, MetricaSaudeMaquina> {
  const alvo = new Date(fimPeriodo).getTime();
  const cobre = (m: MetricaSaudeMaquina) =>
    new Date(m.period_start).getTime() <= alvo && new Date(m.period_end).getTime() >= alvo;
  const distancia = (m: MetricaSaudeMaquina) => Math.abs(new Date(m.period_end).getTime() - alvo);
  const maisAderente = (candidata: MetricaSaudeMaquina, atual: MetricaSaudeMaquina) => {
    if (cobre(candidata) !== cobre(atual)) return cobre(candidata);
    if (distancia(candidata) !== distancia(atual)) return distancia(candidata) < distancia(atual);
    return new Date(candidata.calculated_at).getTime() > new Date(atual.calculated_at).getTime();
  };

  const escolhidas = new Map<string, MetricaSaudeMaquina>();
  for (const metrica of metricas) {
    const atual = escolhidas.get(metrica.machine_id);
    if (!atual || maisAderente(metrica, atual)) escolhidas.set(metrica.machine_id, metrica);
  }
  return escolhidas;
}

function calculateDailyTrend(jobs: Job[], prevJobs: Job[], dateRange: DateRange) {
  const days: Record<string, { produced: number; target: number; prevProduced: number }> = {};

  // Calculate previous period offset in days
  const duration = differenceInDays(dateRange.end, dateRange.start) + 1;

  // Initialize all days in range
  let current = new Date(dateRange.start);
  while (current <= dateRange.end) {
    const dateStr = format(current, 'dd/MM');
    days[dateStr] = { produced: 0, target: 0, prevProduced: 0 };
    current = subDays(current, -1);
  }

  jobs.forEach(job => {
    const date = format(new Date(job.created_at), 'dd/MM');
    if (days[date]) {
      days[date].produced += job.produced_quantity || 0;
      days[date].target += job.quantity || 0;
    }
  });

  prevJobs.forEach(job => {
    // Map previous period date to corresponding current period date string
    const prevDate = new Date(job.created_at);
    const mappedDate = format(subDays(prevDate, -duration), 'dd/MM');
    if (days[mappedDate]) {
      days[mappedDate].prevProduced += job.produced_quantity || 0;
    }
  });

  return Object.entries(days).map(([date, data]) => ({ date, ...data }));
}

function calculateEfficiencyTrend(jobs: Job[], prevJobs: Job[], dateRange: DateRange) {
  const days: Record<string, { produced: number; target: number; prevProduced: number; prevTarget: number }> = {};
  const duration = differenceInDays(dateRange.end, dateRange.start) + 1;

  let current = new Date(dateRange.start);
  while (current <= dateRange.end) {
    const dateStr = format(current, 'dd/MM');
    days[dateStr] = { produced: 0, target: 0, prevProduced: 0, prevTarget: 0 };
    current = subDays(current, -1);
  }

  jobs.forEach(job => {
    const date = format(new Date(job.created_at), 'dd/MM');
    if (days[date]) {
      days[date].produced += job.produced_quantity || 0;
      days[date].target += job.quantity || 0;
    }
  });

  prevJobs.forEach(job => {
    const prevDate = new Date(job.created_at);
    const mappedDate = format(subDays(prevDate, -duration), 'dd/MM');
    if (days[mappedDate]) {
      days[mappedDate].prevProduced += job.produced_quantity || 0;
      days[mappedDate].prevTarget += job.quantity || 0;
    }
  });

  return Object.entries(days).map(([date, data]) => ({
    date,
    efficiency: data.target > 0 ? (data.produced / data.target) * 100 : 0,
    prevEfficiency: data.prevTarget > 0 ? (data.prevProduced / data.prevTarget) * 100 : 0,
  }));
}

function calculateTopOperators(completedJobs: Job[], profiles: Profile[]) {
  // A.9.66: a eficiência do operador era `produced / (jobs * 100)`, ou seja as
  // 100 peças por job eram um divisor inventado (todo mundo aparecia perto de
  // 0%). Agora é peças boas / peças previstas dos jobs concluídos do operador.
  const operatorStats: Record<string, { produced: number; jobs: number; planned: number }> = {};
  completedJobs.forEach(job => {
    // Group by operator_id; jobs without one (legacy data) cannot be reliably
    // attributed and are skipped to avoid incorrect rankings.
    const key = job.operator_id;
    if (!key) return;
    if (!operatorStats[key]) operatorStats[key] = { produced: 0, jobs: 0, planned: 0 };
    operatorStats[key].produced += job.produced_quantity || 0;
    operatorStats[key].planned += job.quantity || 0;
    operatorStats[key].jobs += 1;
  });

  return Object.entries(operatorStats)
    .sort(([, a], [, b]) => b.produced - a.produced)
    .slice(0, 5)
    .map(([userId, stats], index) => {
      const profile = profiles.find(p => p.id === userId);
      return {
        name: profile?.full_name || `Operador ${index + 1}`,
        produced: stats.produced,
        efficiency: stats.planned > 0 ? Math.min(100, (stats.produced / stats.planned) * 100) : 0,
      };
    });
}

export function getDateRangePresets(): DateRange[] {
  const now = new Date();
  return [
    { label: 'Hoje', start: subDays(now, 0), end: now },
    { label: 'Esta Semana', start: startOfWeek(now, { weekStartsOn: 1 }), end: endOfWeek(now, { weekStartsOn: 1 }) },
    { label: 'Este Mês', start: startOfMonth(now), end: endOfMonth(now) },
    { label: 'Mês Passado', start: startOfMonth(subMonths(now, 1)), end: endOfMonth(subMonths(now, 1)) },
  ];
}
