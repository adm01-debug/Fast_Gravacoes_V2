/**
 * Job State Machine — defines valid status transitions.
 * Prevents illegal state changes (e.g. "finished" → "queue").
 */

import type { JobStatus } from '../types/job.schema';

// Etapa 109: 'buffer' e 'packaging' continuam no CHECK de jobs.status (histórico),
// mas nada grava esses valores — a embalagem é a tabela própria packaging_tasks,
// criada pelo gatilho on_job_finished_create_packaging_task quando a OS vai para
// 'finished'. Sem origem nem destino, saíram do mapa: 'finished' é terminal e
// qualquer transição para os dois estados é recusada.
const TRANSITIONS: Partial<Record<JobStatus, JobStatus[]>> = {
  queue: ['scheduled', 'ready', 'cancelled'],
  scheduled: ['ready', 'production', 'queue', 'cancelled'],
  ready: ['production', 'scheduled', 'queue', 'cancelled'],
  production: ['paused', 'delayed', 'finished', 'rework', 'cancelled'],
  paused: ['production', 'cancelled'],
  delayed: ['production', 'cancelled'],
  rework: ['production', 'finished', 'cancelled'],
  finished: [],
  cancelled: ['queue'],
};

export function canTransition(from: JobStatus, to: JobStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function getValidTransitions(current: JobStatus): JobStatus[] {
  return TRANSITIONS[current] ?? [];
}

export function assertTransition(from: JobStatus, to: JobStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(
      `Transição inválida: "${from}" → "${to}". Transições válidas: ${getValidTransitions(from).join(', ') || 'nenhuma (estado terminal)'}`
    );
  }
}
