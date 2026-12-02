import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef } from 'react';
import { createAppError, createMutationErrorHandler, showErrorToast } from '@/lib/errorHandling';
import { QUERY_KEYS, STALE_TIMES } from '@/lib/queryConfig';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { jobsService, ArchiveRefusedError } from '../services/jobsService';
import type { Job, JobStatus } from '../services/jobsService';
import { useTechniques } from './useTechniques';
import type { Technique } from '../services/techniquesService';

// Error context for debugging
const JOBS_ERROR_CONTEXT = {
  hooks: {
    jobs: { entity: 'jobs', operation: 'fetch' },
    updateStatus: { entity: 'jobs', operation: 'update_status' },
    updateJob: { entity: 'jobs', operation: 'update' },
    deleteJob: { entity: 'jobs', operation: 'delete' },
    archiveJob: { entity: 'jobs', operation: 'archive' },
  }
};

export const STATIC_STALE_TIME = STALE_TIMES.STATIC;
export const JOBS_STALE_TIME = STALE_TIMES.DYNAMIC;

/**
 * Janela de agrupamento dos eventos de tempo real da tabela `jobs`.
 *
 * Uma operacao em lote (exclusao multipla, mudanca de status em massa, a rotina
 * que promove queue -> ready) emite um `postgres_changes` por linha alterada.
 * Sem agrupamento, cada evento disparava uma releitura da tabela inteira — 50
 * OS alteradas = 50 consultas. A janela e' fixa a partir do primeiro evento
 * (nao reinicia a cada evento), entao a rajada vira uma unica invalidacao e a
 * atualizacao nunca fica esperando por eventos que continuam chegando.
 */
export const JOBS_REALTIME_COALESCE_MS = 300;

export function useJobs() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: QUERY_KEYS.JOBS,
    queryFn: async () => {
      try {
        return await jobsService.getAll();
      } catch (error) {
        throw createAppError(error, JOBS_ERROR_CONTEXT.hooks.jobs);
      }
    },
    staleTime: JOBS_STALE_TIME,
  });

  const coalesceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (coalesceTimer.current) clearTimeout(coalesceTimer.current);
    coalesceTimer.current = null;
  }, []);

  // Shared realtime channel — see src/lib/realtimeChannel.ts. Multiple
  // `useJobs` consumers (14+ call sites in this codebase, plus StrictMode
  // double-mount) reuse one channel, avoiding the "cannot add
  // `postgres_changes` callbacks ... after `subscribe()`" crash.
  useRealtimeChannel('jobs-changes', [{ table: 'jobs' }], () => {
    // Ja ha uma invalidacao agendada nesta janela: o evento entra nela.
    if (coalesceTimer.current) return;
    coalesceTimer.current = setTimeout(() => {
      coalesceTimer.current = null;
      // QUERY_KEYS.JOBS (['jobs']) ja atinge QUERY_KEYS.JOBS_RECENT
      // (['jobs', 'recent']) por prefixo — invalidar as duas repetia o trabalho
      // sem alcancar nenhuma consulta a mais.
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PAGINATED_JOBS });
    }, JOBS_REALTIME_COALESCE_MS);
  });

  return query;
}

export function useUpdateJobStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ jobId, status, cancelReason }: { jobId: string; status: JobStatus; cancelReason?: string }) => {
      try {
        return await jobsService.updateStatus(jobId, status, cancelReason);
      } catch (error) {
        throw createAppError(error, JOBS_ERROR_CONTEXT.hooks.updateStatus);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS_RECENT });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PAGINATED_JOBS });
    },
    onError: createMutationErrorHandler('Erro ao atualizar status do job'),
  });
}

export function useUpdateJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ jobId, data }: { jobId: string; data: Partial<Job> }) => {
      try {
        return await jobsService.update(jobId, data);
      } catch (error) {
        throw createAppError(error, JOBS_ERROR_CONTEXT.hooks.updateJob);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS_RECENT });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PAGINATED_JOBS });
    },
    onError: createMutationErrorHandler('Erro ao atualizar job'),
  });
}

export function useDeleteJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (jobId: string) => {
      try {
        await jobsService.delete(jobId);
      } catch (error) {
        throw createAppError(error, JOBS_ERROR_CONTEXT.hooks.deleteJob);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS_RECENT });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PAGINATED_JOBS });
    },
    onError: createMutationErrorHandler('Erro ao excluir job'),
  });
}

export function useArchiveJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (jobId: string) => {
      try {
        return await jobsService.archive(jobId);
      } catch (error) {
            // Recusa de negocio ja' carrega o motivo exato da RPC: embrulhar em
            // AppError trocaria o texto por uma mensagem generica.
            if (error instanceof ArchiveRefusedError) throw error;
        throw createAppError(error, JOBS_ERROR_CONTEXT.hooks.archiveJob);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS_RECENT });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PAGINATED_JOBS });
    },
        onError: (error) => {
          // O handler padrao fixa "Erro ao arquivar OS" e esconde se a OS parou por
          // embalagem ou por remessa em andamento.
          showErrorToast(
            error,
            error instanceof ArchiveRefusedError ? error.message : 'Erro ao arquivar OS',
            JOBS_ERROR_CONTEXT.hooks.archiveJob
          );
        },
  });
}

export interface BufferTechniqueStatus {
  technique: Technique;
  readyCount: number;
  queueCount: number;
  isHealthy: boolean;
  isCritical: boolean;
  isWarning: boolean;
}

export function useBufferStatus() {
  const { data: jobs } = useJobs();
  const { data: techniques } = useTechniques();

  return useMemo(() => {
    if (!jobs || !techniques) {
      return { bufferByTechnique: [] as BufferTechniqueStatus[], isLoading: true };
    }

    const jobsByTechnique = new Map<string, Job[]>();
    for (const job of jobs) {
      if (!job.technique_id) continue;
      const list = jobsByTechnique.get(job.technique_id) || [];
      list.push(job);
      jobsByTechnique.set(job.technique_id, list);
    }

    const bufferByTechnique: BufferTechniqueStatus[] = techniques.map(technique => {
      const techniqueJobs = jobsByTechnique.get(technique.id) || [];

      let readyCount = 0;
      let queueCount = 0;
      let hasActiveWork = false;

      for (const job of techniqueJobs) {
        if (job.status === 'ready') readyCount++;
        else if (job.status === 'queue') queueCount++;
        else if (['production', 'scheduled', 'delayed', 'paused', 'rework'].includes(job.status)) {
          hasActiveWork = true;
        }
      }

      const hasWork = readyCount > 0 || queueCount > 0 || hasActiveWork;

      return {
        technique,
        readyCount,
        queueCount,
        isHealthy: readyCount >= 3,
        isCritical: hasWork && readyCount === 0,
        isWarning: hasWork && readyCount > 0 && readyCount < 3,
      };
    }).filter(item => item.queueCount > 0 || item.readyCount > 0 || item.isCritical);

    return { bufferByTechnique, isLoading: false };
  }, [jobs, techniques]);
}
