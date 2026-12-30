import type { JobStatus } from './job.schema';

/**
 * Status que têm coluna no quadro Kanban (`src/pages/KanbanBoard.tsx`:
 * `statusColumns` + `exceptionStatuses`).
 *
 * `jobStatusSchema` tem 13 status, mas o quadro só desenha 10: uma OS em
 * `cancelled`, `buffer` ou `packaging` não ganha cartão e, portanto, não tem
 * elemento `data-focus-id` para o `?focus=<id>` achar — o deep-link ficava
 * tentando por ~3s e desistia calado. Quem oferece um destino `/kanban?focus=`
 * filtra por esta lista. O teste `kanbanColumns.test.ts` quebra se o quadro
 * ganhar ou perder uma coluna sem atualizar aqui.
 */
export const KANBAN_COLUMN_STATUSES = [
  'queue',
  'ready',
  'scheduled',
  'production',
  'finished',
  'paused',
  'delayed',
  'rework',
  'waiting_art',
  'waiting_material',
] as const satisfies readonly JobStatus[];

/** `true` quando o status ganha cartão no quadro — logo, quando `?focus=` acha o elemento. */
export function hasKanbanColumn(status: string): boolean {
  return (KANBAN_COLUMN_STATUSES as readonly string[]).includes(status);
}
