import { useQueries } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useMemo, useCallback } from 'react';
import { differenceInMinutes } from 'date-fns';
import { type Job as DbJob } from '../services/jobsService';
import { type Technique as DbTechnique } from '../services/techniquesService';
import { type Machine as DbMachine } from '../../production/services/machinesService';
import { AUTO_REFRESH_INTERVAL_MS, QUERY_KEYS, STALE_TIMES, calculateRetryDelay, intervaloAuto } from '@/lib/queryConfig';
import { createAppError } from '@/lib/errorHandling';
import { formatDateOnly } from '@/lib/dateUtils';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { jobsService } from '../services/jobsService';
import { machinesService } from '../../production/services/machinesService';
import { useAuth } from '@/features/auth';

// Retry configuration for connection failures
const RETRY_CONFIG = {
  retry: 3,
  retryDelay: (attemptIndex: number) => calculateRetryDelay(attemptIndex),
};

// Context-specific error messages
const SCHEDULING_ERROR_CONTEXT = {
  profiles: { entity: 'operator-profiles', operation: 'fetch' },
  techniques: { entity: 'techniques', operation: 'fetch' },
  machines: { entity: 'machines', operation: 'fetch' },
  jobs: { entity: 'jobs', operation: 'fetch' },
};

/**
 * Combined hook that fetches all scheduling data in a single place
 * and provides derived data and helper functions.
 *
 * This reduces duplicate subscriptions and provides a centralized data layer.
 * Includes automatic retry on connection failures and specific error handling.
 *
 * `intervalo` (datas `yyyy-MM-dd`) é para quem navega no tempo (calendários): a
 * lista recente deixa de fora OS finalizada criada há mais de 30 dias, então a
 * janela visível é lida do servidor e unida a ela.
 */
export function useSchedulingData(intervalo?: { start: string; end: string }) {
    const { user } = useAuth();
  const isAuthenticated = Boolean(user?.id);
  const inicio = intervalo?.start ?? '';
  const fim = intervalo?.end ?? '';

  // Using useQueries for parallel data fetching
  const results = useQueries({
    queries: [
      {
        queryKey: QUERY_KEYS.OPERATOR_PROFILES,
        queryFn: async () => {
          const { data, error } = await supabase.from('profiles').select('id, full_name, avatar_url');
          if (error) throw createAppError(error, SCHEDULING_ERROR_CONTEXT.profiles);
          return data;
        },
        enabled: isAuthenticated,
        staleTime: STALE_TIMES.STATIC,
        ...RETRY_CONFIG,
      },
      {
        queryKey: QUERY_KEYS.TECHNIQUES,
        queryFn: async () => {
          const { data, error } = await supabase.from('techniques').select('*').order('name');
          if (error) throw createAppError(error, SCHEDULING_ERROR_CONTEXT.techniques);
          return data as DbTechnique[];
        },
        enabled: isAuthenticated,
        staleTime: STALE_TIMES.STATIC,
        ...RETRY_CONFIG,
      },
      {
        queryKey: QUERY_KEYS.MACHINES_ALL,
        queryFn: async () => {
          try {
            return await machinesService.getAll();
          } catch (error) {
            throw createAppError(error, SCHEDULING_ERROR_CONTEXT.machines);
          }
        },
        enabled: isAuthenticated,
        staleTime: STALE_TIMES.STATIC,
        ...RETRY_CONFIG,
      },
      {
        queryKey: QUERY_KEYS.JOBS_RECENT,
        queryFn: async () => {
          try {
            const data = await jobsService.getAll({ recentOnly: true });
            return data as unknown as DbJob[];
          } catch (error) {
            throw createAppError(error, SCHEDULING_ERROR_CONTEXT.jobs);
          }
        },
        enabled: isAuthenticated,
        staleTime: STALE_TIMES.DYNAMIC,
        // Cadencia propria das telas de operacao (Kanban, operador, fila): o
        // QueryClient nao poe mais toda consulta do app em poll. Vale so para a
        // lista de OS — perfis, tecnicas e maquinas sao cadastro.
        refetchInterval: () => intervaloAuto(AUTO_REFRESH_INTERVAL_MS),
        ...RETRY_CONFIG,
      },
      {
        // Prefixo ['jobs']: as invalidações de OS alcançam a janela também.
        queryKey: [...QUERY_KEYS.JOBS, 'range', inicio, fim],
        queryFn: async () => {
          try {
            const query = supabase
              .from('jobs')
              .select('*, machines(name, code)')
              .gte('scheduled_date', inicio)
              .lte('scheduled_date', fim)
              .order('scheduled_date')
              .order('id');
            return (await fetchAllRows((o, l) => query.range(o, o + l - 1))) as unknown as DbJob[];
          } catch (error) {
            throw createAppError(error, SCHEDULING_ERROR_CONTEXT.jobs);
          }
        },
        enabled: isAuthenticated && Boolean(intervalo),
        staleTime: STALE_TIMES.DYNAMIC,
        refetchInterval: () => intervaloAuto(AUTO_REFRESH_INTERVAL_MS),
        ...RETRY_CONFIG,
      },
    ],
  });

  const [profilesQuery, techniquesQuery, machinesQuery, jobsQuery, rangeQuery] = results;

  const jobs = useMemo(() => {
    const recentes = jobsQuery.data || [];
    if (!rangeQuery.data) return recentes;
    const ids = new Set(recentes.map((j) => j.id));
    return [...recentes, ...rangeQuery.data.filter((j) => !ids.has(j.id))];
  }, [jobsQuery.data, rangeQuery.data]);

  // Só segura a tela no esqueleto quando, sem a janela, ela diria "vazio": assim
  // navegar por datas que a lista recente já cobre não pisca.
  const carregandoJanela =
    rangeQuery.isLoading &&
    !jobs.some((j) => !!j.scheduled_date && j.scheduled_date >= inicio && j.scheduled_date <= fim);
  const isLoadingJobs = jobsQuery.isLoading || carregandoJanela;

  const refetchRecentes = jobsQuery.refetch;
  const refetchJanela = rangeQuery.refetch;
  const refetchComJanela = useCallback(
    () => Promise.all([refetchRecentes(), refetchJanela()]).then(([recentes]) => recentes),
    [refetchRecentes, refetchJanela],
  );
  const refetchJobs = intervalo ? refetchComJanela : refetchRecentes;

  // Note: the original "app-core-sync" channel was removed because it collided
  // with `useJobs`/`useMachines`/`useTechniques`, which already invalidate the
  // same query keys via their own realtime subscriptions (see
  // src/lib/realtimeChannel.ts). Keeping both produced Supabase's
  // "cannot add `postgres_changes` callbacks after `subscribe()`" error.

  // Pre-build Maps for O(1) lookups instead of O(n) .find()
  const techniquesMap = useMemo(() => {
    const map = new Map<string, DbTechnique>();
    techniquesQuery.data?.forEach(t => map.set(t.id, t));
    return map;
  }, [techniquesQuery.data]);

  const machinesMap = useMemo(() => {
    const map = new Map<string, DbMachine>();
    machinesQuery.data?.forEach(m => map.set(m.id, m));
    return map;
  }, [machinesQuery.data]);

  const profilesMap = useMemo(() => {
    const map = new Map<string, { id: string; full_name: string | null; avatar_url: string | null }>();
    profilesQuery.data?.forEach(p => map.set(p.id, p));
    return map;
  }, [profilesQuery.data]);

  // Helper functions using O(1) Map lookups
  const getOperatorById = useCallback((id: string | null) => {
    if (!id) return undefined;
    return profilesMap.get(id);
  }, [profilesMap]);

  const getTechniqueById = useCallback((id: string): DbTechnique | undefined => {
    return techniquesMap.get(id);
  }, [techniquesMap]);

  const getMachineById = useCallback((id: string | null): DbMachine | undefined => {
    if (!id) return undefined;
    return machinesMap.get(id);
  }, [machinesMap]);

  const getMachinesByTechnique = useCallback((techniqueId: string): DbMachine[] => {
    return machinesQuery.data?.filter(m => m.technique_id === techniqueId) || [];
  }, [machinesQuery.data]);

  const getJobsByStatus = useCallback((status: DbJob['status']): DbJob[] => {
    return jobsQuery.data?.filter(j => j.status === status) || [];
  }, [jobsQuery.data]);

  const getJobsByMachine = useCallback((machineId: string): DbJob[] => {
    return jobsQuery.data?.filter(j => j.machine_id === machineId) || [];
  }, [jobsQuery.data]);

  const getJobsByTechnique = useCallback((techniqueId: string): DbJob[] => {
    return jobsQuery.data?.filter(j => j.technique_id === techniqueId) || [];
  }, [jobsQuery.data]);

  // Single-pass stats computation (replaces 9+ separate .filter() calls)
  const stats = useMemo(() => {
    const jobs = jobsQuery.data || [];
    const today = formatDateOnly(new Date());

    const result = {
      total: jobs.length,
      completed: 0, inProgress: 0, delayed: 0, queue: 0,
      ready: 0, scheduled: 0, paused: 0, rework: 0,
      todayScheduled: 0, todayCompleted: 0, todayInProgress: 0, todayDelayed: 0,
      totalPieces: 0, completedPieces: 0, lostPieces: 0,
    };

    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i];
      const isToday = j.scheduled_date === today;

      const quantity = Number(j.quantity) || 0;
      result.totalPieces += quantity;
      result.lostPieces += Number(j.lost_pieces) || 0;

      if (isToday) result.todayScheduled++;

      switch (j.status) {
        case 'finished':
          result.completed++;
          result.completedPieces += quantity;
          if (isToday) result.todayCompleted++;
          break;
        case 'production':
          result.inProgress++;
          if (isToday) result.todayInProgress++;
          break;
        case 'delayed':
          result.delayed++;
          if (isToday) result.todayDelayed++;
          break;
        case 'queue': result.queue++; break;
        case 'ready': result.ready++; break;
        case 'scheduled': result.scheduled++; break;
        case 'paused': result.paused++; break;
        case 'rework': result.rework++; break;
      }
    }

    return result;
  }, [jobsQuery.data]);

  // OEE History (14 dias) — extraído do return para respeitar Rules of Hooks
  const oeeTrend = useMemo(() => {
    const jobs = jobsQuery.data || [];
    const trend: Array<{ date: string; oee: number | null }> = [];
    const now = new Date();
    const days = 14;

    const jobsByDateMap = new Map<string, DbJob[]>();
    jobs.forEach(j => {
      if (j.status === 'finished' && j.actual_end_time) {
        const d = formatDateOnly(new Date(j.actual_end_time));
        const list = jobsByDateMap.get(d) || [];
        list.push(j);
        jobsByDateMap.set(d, list);
      }
    });

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(now.getDate() - i);
      const dateStr = formatDateOnly(date);

      const dayJobs = jobsByDateMap.get(dateStr) || [];

      if (dayJobs.length === 0) {
        trend.push({ date: dateStr, oee: 0 });
        continue;
      }

      let totalActual = 0, totalEstimated = 0;
      for (let j = 0; j < dayJobs.length; j++) {
        const job = dayJobs[j];
        if (job.actual_start_time && job.actual_end_time) {
          totalActual += Math.max(0, differenceInMinutes(new Date(job.actual_end_time), new Date(job.actual_start_time)));
        }
        totalEstimated += Number(job.estimated_duration) || 60;
      }

      // A.9.89: dia sem tempo apurado nao vira 100% de eficiencia. O dia continua
      // na serie (com oee nulo) para os 14 dias nao encolherem no grafico.
      if (totalActual <= 0) {
        trend.push({ date: dateStr, oee: null });
        continue;
      }
      const oee = Math.min(100, (totalEstimated / totalActual) * 100);
      trend.push({ date: dateStr, oee: Math.round(oee) });
    }
    return trend;
  }, [jobsQuery.data]);

  // Capacity Trend (7 dias) — extraído do return para respeitar Rules of Hooks
  const capacityTrend = useMemo(() => {
    const jobs = jobsQuery.data || [];
    const trend: Array<{ date: string; load: number; jobCount: number; risk: 'high' | 'medium' | 'low' }> = [];
    const days = 7;

    const jobsByScheduledDateMap = new Map<string, DbJob[]>();
    jobs.forEach(j => {
      if (j.scheduled_date) {
        const d = j.scheduled_date;
        const existing = jobsByScheduledDateMap.get(d) || [];
        existing.push(j);
        jobsByScheduledDateMap.set(d, existing);
      }
    });

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      const dateStr = formatDateOnly(date);

      const dayJobs = jobsByScheduledDateMap.get(dateStr) || [];
      const load = dayJobs.reduce((sum, j) => sum + (j.estimated_duration || 0), 0);

      trend.push({
        date: dateStr,
        load,
        jobCount: dayJobs.length,
        risk: load > 480 ? 'high' : load > 300 ? 'medium' : 'low',
      });
    }
    return trend;
  }, [jobsQuery.data]);

  return {
    // Raw data
    jobs,
    techniques: techniquesQuery.data || [],
    machines: machinesQuery.data || [],
    profiles: profilesQuery.data || [],

    // Loading states
    isLoading: isLoadingJobs || techniquesQuery.isLoading || machinesQuery.isLoading,
    isLoadingJobs,
    isLoadingTechniques: techniquesQuery.isLoading,
    isLoadingMachines: machinesQuery.isLoading,

    // Error states
    error: jobsQuery.error || rangeQuery.error || techniquesQuery.error || machinesQuery.error,

    // A.18.82: carimbo "Atualizado às" das telas de operacao
    jobsUpdatedAt: jobsQuery.dataUpdatedAt,
    isFetchingJobs: jobsQuery.isFetching,

    // Helper functions
    getOperatorById,
    getTechniqueById,
    getMachineById,
    getMachinesByTechnique,
    getJobsByStatus,
    getJobsByMachine,
    getJobsByTechnique,

    // Derived stats
    stats,

    // Refetch functions
    refetchJobs,
    refetchAll: () => {
      refetchJobs();
      techniquesQuery.refetch();
      machinesQuery.refetch();
    },

    // OEE History and Capacity Monitoring (memoizados acima)
    oeeTrend,
    capacityTrend,
  };
}

// Etapa 199: useJobsData e useMachinesData sairam — eram "selectors for backward
// compatibility" sem nenhum consumidor. useTechniquesData FICA: e usado por
// PackagingSlaOverridesManager.tsx:18.
export function useTechniquesData() {
  const { techniques, isLoadingTechniques } = useSchedulingData();
  return { data: techniques, isLoading: isLoadingTechniques };
}
