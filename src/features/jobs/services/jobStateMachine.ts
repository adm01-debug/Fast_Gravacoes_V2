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
  queue: ['scheduled', 'ready', 'waiting_art', 'waiting_material', 'cancelled'],
  scheduled: ['ready', 'production', 'queue', 'waiting_art', 'waiting_material', 'cancelled'],
  ready: ['production', 'scheduled', 'queue', 'waiting_art', 'waiting_material', 'cancelled'],
  // Esperas: só antes de começar, e a saída é sempre para a fila — é nesse
  // retorno que o relógio da gravação começa (arte aprovada e material liberado).
  waiting_art: ['queue', 'waiting_material', 'cancelled'],
  waiting_material: ['queue', 'waiting_art', 'cancelled'],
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
