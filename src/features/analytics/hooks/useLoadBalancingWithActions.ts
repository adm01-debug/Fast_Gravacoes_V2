import { useMemo, useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useJobs, useTechniques } from '@/features/jobs';
import { useMachines } from '@/features/production';
import { toast } from 'sonner';
import { format, isValid as isValidDate } from 'date-fns';
import { showErrorToast, createAppError } from '@/lib/errorHandling';
import { MachineLoad, LoadBalancingSuggestion, TechniqueLoadSummary } from '../types';
import { useBusinessConfig } from '@/features/admin';
import { operatingWindowMinutes } from '@/lib/businessHours';

const LOAD_BALANCING_ERROR_CONTEXT = {
  applySuggestion: { entity: 'jobs', operation: 'apply_load_balancing' },
  applyMultiple: { entity: 'jobs', operation: 'apply_multiple_load_balancing' },
};

export interface ApplySuggestionResult {
  success: boolean;
  jobId: string;
  orderNumber: string;
  fromMachine: string;
  toMachine: string;
}

function toResult(suggestion: LoadBalancingSuggestion, success: boolean): ApplySuggestionResult {
  return {
    success,
    jobId: suggestion.jobId,
    orderNumber: suggestion.orderNumber,
    fromMachine: suggestion.currentMachineName,
    toMachine: suggestion.suggestedMachineName,
  };
}

// Caminho unico de escrita (individual e em lote). Sem upsert: `authenticated`
// so tem UPDATE por coluna em jobs (42501).
async function moveJob(
  suggestion: LoadBalancingSuggestion,
  context: Record<string, unknown>,
): Promise<ApplySuggestionResult> {
  const { data, error } = await supabase
    .from('jobs')
    .update({ machine_id: suggestion.suggestedMachineId })
    .eq('id', suggestion.jobId)
    .select('id');

  // UPDATE barrado pela RLS volta sem erro e com 0 linhas.
  if (error || !data?.length) throw createAppError(error ?? { code: '42501' }, context);

  return toResult(suggestion, true);
}

export function useLoadBalancingWithActions(targetDate?: Date) {
  const { data: jobs } = useJobs();
  const { data: machines } = useMachines();
  const { data: techniques } = useTechniques();
  const queryClient = useQueryClient();
  const { getConfig, isLoading: configLoading } = useBusinessConfig();

  // A.9.104: a capacidade era 11h fixas e divergia do Planejamento (que usa
  // business_config.operating_hours). Agora as duas telas usam a mesma jornada.
  const dailyCapacityMinutes = useMemo(() => {
    const hours = getConfig<{ start?: string; end?: string }>('operating_hours', {});
    return operatingWindowMinutes(hours);
  }, [getConfig]);

  // Mutation to apply a single suggestion
  const applySuggestionMutation = useMutation({
    mutationFn: (suggestion: LoadBalancingSuggestion): Promise<ApplySuggestionResult> =>
      moveJob(suggestion, LOAD_BALANCING_ERROR_CONTEXT.applySuggestion),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['paginated-jobs'] });
      toast.success(`Job ${result.orderNumber} movido`, {
        description: `${result.fromMachine} → ${result.toMachine}`,
      });
    },
    onError: (error, suggestion) => {
      showErrorToast(error, `Erro ao mover job ${suggestion.orderNumber}`);
    },
  });

  // Mutation to apply multiple suggestions — one update per job, partial failures are reported
  const applyMultipleSuggestionsMutation = useMutation({
    mutationFn: async (suggestions: LoadBalancingSuggestion[]): Promise<ApplySuggestionResult[]> => {
      if (suggestions.length === 0) return [];

      // Um de cada vez: o trigger check_job_overlap so enxerga o update anterior
      // depois do commit; em paralelo duas OS cairiam no mesmo horario da maquina.
      const results: ApplySuggestionResult[] = [];
      let firstError: unknown;
      for (const s of suggestions) {
        try {
          results.push(await moveJob(s, LOAD_BALANCING_ERROR_CONTEXT.applyMultiple));
        } catch (error) {
          firstError ??= error;
          results.push(toResult(s, false));
        }
      }

      // Nada gravado: cai no onError em vez de resolver como sucesso
      if (results.every(r => !r.success)) throw firstError;

      return results;
    },
    onSuccess: (results) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      queryClient.invalidateQueries({ queryKey: ['paginated-jobs'] });
      const failed = results.filter(r => !r.success);
      if (failed.length === 0) {
        toast.success(`${results.length} job(s) redistribuído(s) com sucesso`);
        return;
      }
      toast.warning(`${results.length - failed.length} job(s) redistribuído(s), ${failed.length} com falha`, {
        description: `Não movidos: ${failed.map(r => r.orderNumber).join(', ')}`,
      });
    },
    onError: (error, suggestions) => {
      showErrorToast(
        error,
        `Erro ao redistribuir: nenhum dos ${suggestions.length} job(s) foi movido (${suggestions.map(s => s.orderNumber).join(', ')})`,
      );
    },
  });

  const analysis = useMemo(() => {
    if (!jobs || !machines || !techniques || configLoading) {
      return { byTechnique: [], suggestions: [], isLoading: true };
    }

    // Validate and use targetDate, fallback to today if invalid
    const date = targetDate && isValidDate(targetDate) ? targetDate : new Date();
    const dateStr = format(date, 'yyyy-MM-dd');

    // Calculate load per machine
    const machineLoads = new Map<string, MachineLoad>();

    machines.forEach(machine => {
      const technique = techniques.find(t => t.id === machine.technique_id);
      if (!technique) return;

      // A.3.27: a capacidade do dia é uma duração (minutos), não um limite de
      // ocupação (%). `medium_threshold` guarda percentual desde 12/05/2026.
      const dailyCapacity = dailyCapacityMinutes;

      machineLoads.set(machine.id, {
        machine,
        technique,
        scheduledMinutes: 0,
        availableMinutes: dailyCapacity,
        occupancyRate: 0,
        jobCount: 0,
        jobs: []
      });
    });

    // Assign jobs to machines
    jobs.forEach(job => {
      if (!job.machine_id || !job.scheduled_date) return;
      if (['finished', 'cancelled'].includes(job.status)) return;

      const jobDate = job.scheduled_date;
      if (jobDate !== dateStr) return;

      const load = machineLoads.get(job.machine_id);
      if (!load) return;

      load.scheduledMinutes += job.estimated_duration;
      load.jobCount++;
      load.jobs.push(job);
    });

    // Calculate occupancy rates
    machineLoads.forEach(load => {
      const dailyCapacity = dailyCapacityMinutes;
      load.occupancyRate = Math.min(100, (load.scheduledMinutes / dailyCapacity) * 100);
      load.availableMinutes = Math.max(0, dailyCapacity - load.scheduledMinutes);
    });

    // Group by technique and find imbalances
    const techniqueMap = new Map<string, TechniqueLoadSummary>();
    let suggestionCounter = 0;

    techniques.forEach(technique => {
      const techniqueMachines = Array.from(machineLoads.values())
        .filter(l => l.technique.id === technique.id);

      if (techniqueMachines.length === 0) return;

      const occupancies = techniqueMachines.map(m => m.occupancyRate);
      const avgOccupancy = occupancies.reduce((a, b) => a + b, 0) / occupancies.length;
      const maxOccupancy = Math.max(...occupancies);
      const minOccupancy = Math.min(...occupancies);
      const isUnbalanced = maxOccupancy - minOccupancy > 30;

      // Generate suggestions for unbalanced techniques
      const suggestions: LoadBalancingSuggestion[] = [];

      if (isUnbalanced) {
        // Find overloaded machines and underloaded ones
        const overloaded = techniqueMachines
          .filter(m => m.occupancyRate > avgOccupancy + 15)
          .sort((a, b) => b.occupancyRate - a.occupancyRate);

        const underloaded = techniqueMachines
          .filter(m => m.occupancyRate < avgOccupancy - 15 && m.availableMinutes > 60)
          .sort((a, b) => a.occupancyRate - b.occupancyRate);

        // Minutos livres de cada destino, descontando o que ja foi sugerido para
        // ele: "aplicar todas" nao pode passar da capacidade do dia.
        const freeMinutes = new Map(underloaded.map(m => [m.machine.id, m.availableMinutes]));

        overloaded.forEach(overMachine => {
          // Get movable jobs (not in production, not urgent priority)
          const movableJobs = overMachine.jobs.filter(j =>
            !['production', 'finished'].includes(j.status) &&
            j.priority !== 'urgent'
          );

          movableJobs.forEach(job => {
            const bestTarget = underloaded.find(m =>
              (freeMinutes.get(m.machine.id) ?? 0) >= job.estimated_duration
            );

            if (bestTarget) {
              freeMinutes.set(
                bestTarget.machine.id,
                (freeMinutes.get(bestTarget.machine.id) ?? 0) - job.estimated_duration,
              );
              suggestions.push({
                id: `suggestion-${++suggestionCounter}`,
                jobId: job.id,
                orderNumber: job.order_number,
                client: job.client,
                product: job.product,
                estimatedDuration: job.estimated_duration,
                currentMachineId: overMachine.machine.id,
                currentMachineName: overMachine.machine.name,
                suggestedMachineId: bestTarget.machine.id,
                suggestedMachineName: bestTarget.machine.name,
                currentLoad: overMachine.occupancyRate,
                suggestedLoad: bestTarget.occupancyRate,
                loadDifference: overMachine.occupancyRate - bestTarget.occupancyRate
              });
            }
          });
        });
      }

      // Sort suggestions by load difference (most impactful first)
      const sortedSuggestions = suggestions.sort((a, b) => b.loadDifference - a.loadDifference);

      techniqueMap.set(technique.id, {
        technique,
        machines: techniqueMachines.sort((a, b) => b.occupancyRate - a.occupancyRate),
        averageOccupancy: avgOccupancy,
        maxOccupancy,
        minOccupancy,
        isUnbalanced,
        suggestions: sortedSuggestions
      });
    });

    const allSuggestions = Array.from(techniqueMap.values())
      .flatMap(t => t.suggestions)
      .sort((a, b) => b.loadDifference - a.loadDifference);

    return {
      byTechnique: Array.from(techniqueMap.values()),
      suggestions: allSuggestions,
      isLoading: false
    };
  }, [jobs, machines, techniques, targetDate, dailyCapacityMinutes, configLoading]);

  // Apply a single suggestion
  const applySuggestion = useCallback((suggestion: LoadBalancingSuggestion) => {
    return applySuggestionMutation.mutateAsync(suggestion);
  }, [applySuggestionMutation]);

  // Apply all suggestions for a technique
  const applyAllForTechnique = useCallback((techniqueId: string) => {
    const techSummary = analysis.byTechnique.find(t => t.technique.id === techniqueId);
    if (!techSummary || techSummary.suggestions.length === 0) {
      toast.info('Nenhuma sugestão para aplicar');
      return Promise.resolve([]);
    }
    return applyMultipleSuggestionsMutation.mutateAsync(techSummary.suggestions);
  }, [analysis.byTechnique, applyMultipleSuggestionsMutation]);

  // Apply all suggestions
  const applyAllSuggestions = useCallback(() => {
    if (analysis.suggestions.length === 0) {
      toast.info('Nenhuma sugestão de balanceamento disponível');
      return Promise.resolve([]);
    }
    return applyMultipleSuggestionsMutation.mutateAsync(analysis.suggestions);
  }, [analysis.suggestions, applyMultipleSuggestionsMutation]);

  return {
    ...analysis,
    applySuggestion,
    applyAllForTechnique,
    applyAllSuggestions,
    isApplying: applySuggestionMutation.isPending || applyMultipleSuggestionsMutation.isPending,
    // indice da sugestao sendo aplicada (para o spinner da linha certa)
    applyingSuggestion: applySuggestionMutation.isPending ? applySuggestionMutation.variables : undefined,
  };
}
