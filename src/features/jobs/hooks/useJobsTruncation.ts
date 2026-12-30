import { useQuery } from '@tanstack/react-query';
import { autoRefreshInterval } from '@/lib/queryConfig';
import { jobsService, type JobListFilters } from '../services/jobsService';

/** Chave própria: a checagem não pode compartilhar cache com `useJobs`. */
export const JOBS_TRUNCATION_QUERY_KEY = ['jobs-truncation'] as const;

/**
 * Etapa 180 — várias telas leem a lista de OS em conjunto (`useJobs` →
 * `jobsService.getAll`). Quando a quantidade de OS bate no teto de
 * `JOBS_LIST_LIMIT`, a consulta devolve só uma parte e a tela mostra menos OS
 * do que existem. Antes desta verificação isso era invisível; agora
 * `truncated` alimenta o aviso de `JobsTruncationAlert`.
 */
export function useJobsTruncated(filters?: JobListFilters) {
  return useQuery({
    // Chave inclui o filtro: o Kanban le so o conjunto recente, e checar o
    // conjunto inteiro diria "cortado" onde a tela nao cortou (e vice-versa).
    queryKey: [...JOBS_TRUNCATION_QUERY_KEY, filters ?? null],
    refetchInterval: autoRefreshInterval(300_000),
    staleTime: 120_000,
    retry: false,
    queryFn: () => jobsService.getAllWithMeta(filters),
  });
}
