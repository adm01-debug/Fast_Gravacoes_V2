import type { JobStatus } from '@/constants';

/**
 * Limite de WIP por coluna do Kanban.
 *
 * Fonte unica: a coluna desenha o mesmo numero que a regra de drop aplica.
 * Antes o mapa existia copiado em `DroppableColumn`, em `KanbanBoard` e
 * nenhum dos dois barrava nada — o limite era apenas decorativo e o drop
 * acima dele era aceito.
 */
export const KANBAN_WIP_LIMITS: Partial<Record<JobStatus, number>> = {
  queue: 25,
  ready: 12,
  scheduled: 15,
  production: 10,
  finished: 100,
  paused: 8,
  delayed: 8,
  rework: 5,
};

const SEM_LIMITE = Number.POSITIVE_INFINITY;

/**
 * Colunas de fluxo onde o limite barra a entrada. Pausado/atrasado/retrabalho
 * sao estados de excecao (a OS vai para la por um problema real) e
 * finalizado/cancelado sao terminais: barrar ali travaria a operacao.
 */
export const WIP_ENFORCED_STATUSES: readonly JobStatus[] = ['queue', 'ready', 'scheduled', 'production'];

export function getWipLimit(status: JobStatus): number {
  return KANBAN_WIP_LIMITS[status] ?? SEM_LIMITE;
}

export interface WipCapacity {
  allowed: boolean;
  limit: number;
  current: number;
}

/**
 * `current` ignora a propria OS que esta sendo movida: arrastar uma OS para a
 * coluna onde ela ja esta nao pode contar duas vezes contra o limite.
 */
export function checkWipCapacity(
  targetStatus: JobStatus,
  jobs: readonly { id: string; status: string }[],
  movingJobId?: string,
): WipCapacity {
  const limit = getWipLimit(targetStatus);
  const current = jobs.filter(
    (job) => job.status === targetStatus && job.id !== movingJobId,
  ).length;

  if (!WIP_ENFORCED_STATUSES.includes(targetStatus)) {
    return { allowed: true, limit, current };
  }

  return { allowed: current < limit, limit, current };
}