import { useQuery, useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { createAppError, createMutationErrorHandler, showErrorToast } from '@/lib/errorHandling';
import { AUTO_REFRESH_INTERVAL_MS, QUERY_KEYS, STALE_TIMES, intervaloAuto } from '@/lib/queryConfig';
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

// Etapa 199: STATIC_STALE_TIME saiu — sem consumidor; STALE_TIMES.STATIC segue.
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

/**
 * O timer vive em escopo de MODULO, nao num `useRef` por instancia do hook.
 *
 * A fonte dos eventos e o canal compartilhado de `src/lib/realtimeChannel.ts`:
 * um unico `postgres_changes` faz fanout para todos os consumidores de `useJobs`
 * montados. Varios consumidores na mesma tela e o caso normal (AlertsDashboard
 * monta 4, EfficiencyDashboard 3, Index registra 6 widgets), e com o timer por
 * instancia cada um agendava a sua propria invalidacao: 1 evento com 4
 * consumidores = 4 releituras da tabela, exatamente o que a etapa pede para
 * cortar. Em escopo de modulo, o primeiro consumidor a receber o fanout agenda e
 * os demais entram na mesma janela, qualquer que seja o numero de consumidores.
 *
 * Os `QueryClient` ficam num Set porque a instancia e' propriedade do provider
 * (a arvore de producao tem um; os testes criam um por caso), e invalidar o
 * cliente errado nao atingiria consulta nenhuma.
 */
let coalesceTimer: ReturnType<typeof setTimeout> | null = null;
const pendingClients = new Set<QueryClient>();

function flushJobsInvalidation() {
  coalesceTimer = null;
  const clients = Array.from(pendingClients);
  pendingClients.clear();
  for (const client of clients) {
    // QUERY_KEYS.JOBS (['jobs']) ja atinge QUERY_KEYS.JOBS_RECENT
    // (['jobs', 'recent']) por prefixo — invalidar as duas repetia o trabalho
    // sem alcancar nenhuma consulta a mais.
    client.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
    client.invalidateQueries({ queryKey: QUERY_KEYS.PAGINATED_JOBS });
  }
}

function scheduleJobsInvalidation(client: QueryClient) {
  pendingClients.add(client);
  // Ja ha uma invalidacao agendada nesta janela: o evento entra nela.
  if (coalesceTimer) return;
  coalesceTimer = setTimeout(flushJobsInvalidation, JOBS_REALTIME_COALESCE_MS);
}

/** Zera a janela de agrupamento entre casos de teste (estado de modulo). */
export function __resetJobsRealtimeCoalescingForTests() {
  if (coalesceTimer) clearTimeout(coalesceTimer);
  coalesceTimer = null;
  pendingClients.clear();
}

function useJobsList(queryKey: readonly string[], ler: () => ReturnType<typeof jobsService.getAll>) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey,
    queryFn: async () => {
      try {
        return await ler();
      } catch (error) {
        throw createAppError(error, JOBS_ERROR_CONTEXT.hooks.jobs);
      }
    },
    staleTime: JOBS_STALE_TIME,
    // Cadencia propria: o QueryClient nao poe mais toda consulta em poll, e as
    // telas que leem daqui (EfficiencyDashboard, sequenciamento, balanceamento)
    // precisam da lista de OS se atualizando sozinha.
    refetchInterval: () => intervaloAuto(AUTO_REFRESH_INTERVAL_MS),
  });

  // Shared realtime channel — see src/lib/realtimeChannel.ts. Multiple
  // `useJobs` consumers (14+ call sites in this codebase, plus StrictMode
  // double-mount) reuse one channel, avoiding the "cannot add
  // `postgres_changes` callbacks ... after `subscribe()`" crash. O canal faz
  // fanout do evento para todos eles, por isso o agrupamento e' de modulo.
  useRealtimeChannel('jobs-changes', [{ table: 'jobs' }], () => {
    scheduleJobsInvalidation(queryClient);
  });

  return query;
}

export function useJobs() {
  return useJobsList(QUERY_KEYS.JOBS, () => jobsService.getAll());
}

/**
 * OS não finalizadas (qualquer data) e as finalizadas dos últimos 30 dias — para
 * quem só trabalha com o que está em aberto, sem o histórico disputar o teto de
 * `getAll`. Mesma chave e formato de `useSchedulingData`: o cache é um só.
 */
export function useRecentJobs() {
  return useJobsList(QUERY_KEYS.JOBS_RECENT, () => jobsService.getAll({ recentOnly: true }));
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
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.PAGINATED_JOBS });
    },
    onError: createMutationErrorHandler('Erro ao atualizar status do job'),
  });
}

export function useUpdateJob() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ jobId, data, expectedUpdatedAt }: { jobId: string; data: Partial<Job>; expectedUpdatedAt?: string | null }) => {
      try {
        return await jobsService.update(jobId, data, { expectedUpdatedAt });
      } catch (error) {
        throw createAppError(error, JOBS_ERROR_CONTEXT.hooks.updateJob);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.JOBS });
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
  const { data: jobs } = useRecentJobs();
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

export function useArchivedJobs(opts?: { limit?: number; search?: string }) {
  return useQuery({
    queryKey: ['jobs', 'archived', opts?.limit ?? 200, opts?.search ?? ''],
    queryFn: () => jobsService.listArchived(opts),
    staleTime: 60_000,
  });
}
