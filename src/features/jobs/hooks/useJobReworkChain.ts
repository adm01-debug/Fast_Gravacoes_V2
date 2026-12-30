import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { Job } from '../services/jobsService';

// Só as colunas que a tela do vínculo mostra: número, status e o motivo.
const CHAIN_COLUMNS = 'id, order_number, status, rework_reason, created_at';

export interface ReworkChainJob {
  id: string;
  order_number: string;
  status: string;
  rework_reason: string | null;
  created_at: string;
}

export interface ReworkReason {
  defectType: string | null;
  severity: string | null;
  notes: string | null;
  /** O motivo como está no banco, sem o prefixo técnico `RETRABALHO-EMB:<id>`. */
  raw: string;
}

/**
 * Traduz o `rework_reason` gravado pelo trigger `trg_packaging_defect_create_rework`
 * ("RETRABALHO-EMB:<id> | Defeito: ... | Severidade: ... | Obs: ...") nas partes que
 * o planejamento precisa ler. Motivo escrito à mão, sem esses rótulos, volta inteiro
 * em `raw` — esconder o texto seria pior do que mostrá-lo cru.
 */
export function parseReworkReason(reason?: string | null): ReworkReason | null {
  const trimmed = reason?.trim();
  if (!trimmed) return null;

  const parts = trimmed.split('|').map((part) => part.trim()).filter(Boolean);
  const field = (label: string): string | null => {
    const prefix = `${label.toLowerCase()}:`;
    const part = parts.find((p) => p.toLowerCase().startsWith(prefix));
    const value = part?.slice(label.length + 1).trim();
    return value || null;
  };

  // `Obs` é o último campo concatenado pelo trigger e vem de texto livre do operador:
  // cortar no primeiro `|` esconderia parte da observação, por isso vale até o fim.
  const notesMatch = trimmed.match(/(?:^|\|)\s*Obs:\s*/i);
  const notes = notesMatch
    ? trimmed.slice((notesMatch.index ?? 0) + notesMatch[0].length).trim() || null
    : null;

  return {
    defectType: field('Defeito'),
    severity: field('Severidade'),
    notes,
    raw: parts.filter((p) => !p.toUpperCase().startsWith('RETRABALHO-EMB:')).join(' | ') || trimmed,
  };
}

/**
 * Cadeia de retrabalho de uma OS: a OS que a originou (`parent_job_id`) e as OS de
 * retrabalho que ela gerou. Sem isso o planejamento vê uma OS de alta prioridade
 * aparecer do nada e o custo do retrabalho não volta ao pedido que o causou.
 */
export function useJobReworkChain(
  job?: Pick<Job, 'id' | 'parent_job_id' | 'rework_reason'> | null,
) {
  const jobId = job?.id ?? null;
  const parentJobId = job?.parent_job_id ?? null;

  const parentQuery = useQuery({
    queryKey: ['job-rework-parent', parentJobId],
    queryFn: async (): Promise<ReworkChainJob | null> => {
      if (!parentJobId) return null;
      const { data, error } = await supabase
        .from('jobs')
        .select(CHAIN_COLUMNS)
        .eq('id', parentJobId)
        .maybeSingle();

      if (error) throw error;
      return data ?? null;
    },
    enabled: !!parentJobId,
  });

  const reworkJobsQuery = useQuery({
    queryKey: ['job-rework-children', jobId],
    queryFn: async (): Promise<ReworkChainJob[]> => {
      if (!jobId) return [];
      const { data, error } = await supabase
        .from('jobs')
        .select(CHAIN_COLUMNS)
        .eq('parent_job_id', jobId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      return data ?? [];
    },
    enabled: !!jobId,
  });

  return {
    isRework: !!parentJobId,
    parentJob: parentQuery.data ?? null,
    reason: parseReworkReason(job?.rework_reason),
    reworkJobs: reworkJobsQuery.data ?? [],
    isLoadingParent: parentQuery.isLoading,
    isLoadingReworkJobs: reworkJobsQuery.isLoading,
    isParentError: parentQuery.isError,
    isReworkJobsError: reworkJobsQuery.isError,
  };
}
