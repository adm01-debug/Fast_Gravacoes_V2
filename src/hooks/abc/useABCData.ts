import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { categorizeError } from '@/lib/errorHandling';
import { logger } from '@/lib/logger';
import { defaultQueryOptions, STALE_TIMES } from '@/lib/queryConfig';
import { ABCActivity, ABCCostPool, ABCActivityRate, ABCJobCost } from './types';
import { useTechniques } from '@/features/jobs/hooks/useTechniques';

export function useABCData() {
  // Fetch activities
  const { data: activities = [], isLoading: loadingActivities, error: activitiesError, refetch: refetchActivities } = useQuery({
    queryKey: ['abc-activities'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('abc_activities')
        .select('id, name, description, cost_driver, technique_id, is_active, created_at, updated_at')
        .eq('is_active', true)
        .order('name');

      if (error) {
        if (import.meta.env.DEV) {
          logger.error('[useABCCosts] activities fetch failed: ' + categorizeError(error), error, 'ABC');
        }
        throw error;
      }
      return data as ABCActivity[];
    },
    staleTime: STALE_TIMES.STATIC,
    ...defaultQueryOptions,
  });

  // Fetch cost pools
  const { data: costPools = [], isLoading: loadingPools, error: poolsError, refetch: refetchPools } = useQuery({
    queryKey: ['abc-cost-pools'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('abc_cost_pools')
        .select('id, name, description, pool_type, monthly_budget, is_active, created_at, updated_at')
        .eq('is_active', true)
        .order('name');

      if (error) {
        if (import.meta.env.DEV) {
          logger.error('[useABCCosts] pools fetch failed: ' + categorizeError(error), error, 'ABC');
        }
        throw error;
      }
      return data as ABCCostPool[];
    },
    staleTime: STALE_TIMES.STATIC,
    ...defaultQueryOptions,
  });

  // Fetch activity rates
  const { data: activityRates = [], isLoading: loadingRates, error: ratesError, refetch: refetchRates } = useQuery({
    queryKey: ['abc-activity-rates'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('abc_activity_rates')
        .select('id, activity_id, cost_pool_id, rate_per_unit, period_start, period_end, created_at, updated_at')
        .order('period_start', { ascending: false });

      if (error) {
        if (import.meta.env.DEV) {
          logger.error('[useABCCosts] rates fetch failed: ' + categorizeError(error), error, 'ABC');
        }
        throw error;
      }
      return data as ABCActivityRate[];
    },
    staleTime: STALE_TIMES.STATIC,
    ...defaultQueryOptions,
  });

  // Fetch job costs
  const { data: jobCosts = [], isLoading: loadingJobCosts, error: jobCostsError, refetch: refetchJobCosts } = useQuery({
    queryKey: ['abc-job-costs'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('abc_job_costs')
        .select('id, job_id, activity_id, cost_pool_id, driver_quantity, unit_rate, total_cost, calculated_at, created_at')
        .order('calculated_at', { ascending: false });

      if (error) {
        if (import.meta.env.DEV) {
          logger.error('[useABCCosts] jobCosts fetch failed: ' + categorizeError(error), error, 'ABC');
        }
        throw error;
      }
      return data as ABCJobCost[];
    },
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });

  // Fetch jobs for cost calculation
  const { data: jobs = [], error: jobsError, refetch: refetchJobs } = useQuery({
    queryKey: ['jobs-for-abc'],
    queryFn: async () => {
      // useABCMutations (#1255) tipa `jobs` com a linha inteira; recortar aqui quebra o tipo.
      // eslint-disable-next-line no-restricted-syntax
      const { data, error } = await supabase
        .from('jobs')
        .select('*')
        .in('status', ['finished', 'production'])
        .order('updated_at', { ascending: false })
        .limit(200);

      if (error) {
        if (import.meta.env.DEV) {
          logger.error('[useABCCosts] jobs fetch failed: ' + categorizeError(error), error, 'ABC');
        }
        throw error;
      }
      return data;
    },
    staleTime: STALE_TIMES.DYNAMIC,
    ...defaultQueryOptions,
  });

  // Fetch techniques (shared cache)
  const { data: techniques = [], error: techniquesError, refetch: refetchTechniques } = useTechniques();

  return {
    activities,
    costPools,
    activityRates,
    jobCosts,
    jobs,
    techniques,
    isLoading: loadingActivities || loadingPools || loadingRates || loadingJobCosts,
    // Etapa 166: falha de leitura deixava o painel com custo zerado, indistinguivel de "sem custo apurado".
    error: activitiesError || poolsError || ratesError || jobCostsError || jobsError || techniquesError || null,
    refetchAll: () => {
      void refetchActivities();
      void refetchPools();
      void refetchRates();
      void refetchJobCosts();
      void refetchJobs();
      void refetchTechniques();
    },
  };
}
