import { useMemo } from 'react';
import type { Job as DbJob } from '../services/jobsService';

/**
 * A.18.137 — navegar entre OS dentro do detalhe (`JobDetailsModal`) sem fechar
 * e reabrir o modal. O Kanban ja tinha essa navegacao; os calendarios e a visao
 * do operador abriam a OS sempre "sozinha", obrigando a fechar, procurar o
 * proximo card e clicar de novo.
 */
export interface JobNavigation {
  onPrevious?: () => void;
  onNext?: () => void;
  /** Posicao na lista de origem, ex.: "3 de 12". */
  positionLabel?: string;
}

export function buildJobNavigation(
  jobs: DbJob[] | undefined | null,
  selectedJob: DbJob | null | undefined,
  onSelect: (job: DbJob) => void,
): JobNavigation {
  if (!jobs || !selectedJob) return {};
  const indice = jobs.findIndex((j) => j.id === selectedJob.id);
  if (indice < 0) return {};
  return {
    onPrevious: indice > 0 ? () => onSelect(jobs[indice - 1]) : undefined,
    onNext: indice < jobs.length - 1 ? () => onSelect(jobs[indice + 1]) : undefined,
    positionLabel: `${indice + 1} de ${jobs.length}`,
  };
}

export function useJobNavigation(
  jobs: DbJob[] | undefined | null,
  selectedJob: DbJob | null | undefined,
  onSelect: (job: DbJob) => void,
): JobNavigation {
  return useMemo(() => buildJobNavigation(jobs, selectedJob, onSelect), [jobs, selectedJob, onSelect]);
}
