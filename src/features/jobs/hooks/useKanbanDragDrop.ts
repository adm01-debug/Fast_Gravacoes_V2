/* eslint-disable react-hooks/immutability, react-hooks/exhaustive-deps -- Padrões intencionais: sync com sistemas externos, memoização manual por performance, integração com libs (dnd-kit, framer-motion, supabase realtime). */
import { useState, useCallback } from 'react';
import { DragEndEvent, DragOverEvent, DragStartEvent } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { type Job as DbJob, JobConflictError, jobsService } from '@/features/jobs/services/jobsService';
import { assertTransition } from '@/features/jobs/services/jobStateMachine';
import { checkWipCapacity } from '@/features/jobs/services/kanbanWipLimits';
import { JobStatus } from '@/features/jobs/types/job.schema';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { logger } from '@/lib/logger';
import { toast as undoToast } from '@/features/notifications/components/ToastWithUndo';

interface UseKanbanDragDropProps {
  jobs: DbJob[];
  onJobsUpdate: () => void;
}

export function useKanbanDragDrop({ jobs, onJobsUpdate }: UseKanbanDragDropProps) {
  const [activeJob, setActiveJob] = useState<DbJob | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const { active } = event;
    const draggedJob = jobs.find(job => job.id === active.id);
    if (draggedJob) {
      setActiveJob(draggedJob);
    }
  }, [jobs]);

  const handleDragOver = useCallback((_event: DragOverEvent) => {}, []);

  const handleDragEnd = useCallback(async (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveJob(null);
    if (!over) return;

    const activeJobId = active.id as string;
    const overId = over.id as string;
    const overData = over.data.current;

    const draggedJob = jobs.find(job => job.id === activeJobId);
    if (!draggedJob) return;

    const isColumn = overData?.type === 'column';
    const isJob = overData?.type === 'job';

    let targetStatus: JobStatus | null = null;
    if (isColumn) {
      targetStatus = overData.status as JobStatus;
    } else if (isJob) {
      const targetJob = jobs.find(job => job.id === overId);
      if (targetJob) {
        targetStatus = targetJob.status as JobStatus;
      }
    }

    if (!targetStatus) return;
    const currentStatus = draggedJob.status as JobStatus;

    if (currentStatus === targetStatus && isJob && activeJobId !== overId) {
      await handleReorderWithinColumn(activeJobId, overId, targetStatus);
      return;
    }

    if (currentStatus !== targetStatus) {
      await handleStatusChange(draggedJob, targetStatus);
    }
  }, [jobs, onJobsUpdate]);

  const handleReorderWithinColumn = async (activeJobId: string, overJobId: string, status: JobStatus) => {
    const columnJobs = jobs
      .filter(j => j.status === status)
      .sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));

    const oldIndex = columnJobs.findIndex(j => j.id === activeJobId);
    const newIndex = columnJobs.findIndex(j => j.id === overJobId);

    if (oldIndex === -1 || newIndex === -1) return;
    const newOrder = arrayMove(columnJobs, oldIndex, newIndex);

    setIsUpdating(true);
    try {
      // Upsert vira INSERT ... ON CONFLICT e o banco avalia as colunas NOT NULL
      // de jobs antes de resolver o conflito. A RPC atualiza so as linhas do
      // lote, numa transacao, e recusa se alguma OS do lote saiu do alcance.
      const { error } = await supabase.rpc('apply_job_sort_order', {
        p_order: newOrder.map((job, index) => ({ job_id: job.id, sort_order: index })),
      });

      if (error) throw error;
      toast.success('Ordem atualizada');
      onJobsUpdate();
    } catch (error) {
      // A.2.43: a causa era descartada — o usuario via "Erro ao reordenar" sem
      // que nada chegasse ao log. RLS negando e rede caindo ficavam iguais.
      logger.error('Falha ao reordenar OS no Kanban', error, 'useKanbanDragDrop');
      toast.error('Erro ao reordenar');
    } finally {
      setIsUpdating(false);
    }
  };

  const handleStatusChange = async (draggedJob: DbJob, targetStatus: JobStatus) => {
    const currentStatus = draggedJob.status as JobStatus;

    try {
      assertTransition(currentStatus, targetStatus);
    } catch (err) {
      toast.error('Transição não permitida', {
        description: err instanceof Error ? err.message : 'Estado inválido'
      });
      return;
    }

    // O limite de WIP era só decorativo: a coluna desenhava "10/10" e o drop
    // acima da capacidade era aceito. A regra vive em kanbanWipLimits para que
    // a barra e o bloqueio leiam o mesmo número.
    const capacity = checkWipCapacity(targetStatus, jobs, draggedJob.id);
    if (!capacity.allowed) {
      toast.error('Limite de WIP atingido', {
        description: `${capacity.current}/${capacity.limit} em ${targetStatus}. Conclua uma OS desta coluna antes de mover outra para cá.`,
      });
      return;
    }

    setIsUpdating(true);
    try {
      // Passa pelo jobsService.updateStatus (não por update direto):
      // ele revalida a transição, carimba actual_start/end_time e
      // dispara o sync de status para o Bitrix24 — tudo em um só lugar.
      // A.18.75: a marca nova vem da gravacao, nao do cartao em tela. Guardar
      // draggedJob.updated_at fazia o Desfazer filtrar por uma marca que o banco
      // ja tinha trocado e falhar em toda tentativa.
      const movido = await jobsService.updateStatus(draggedJob.id, targetStatus, undefined, {
        expectedUpdatedAt: draggedJob.updated_at,
      });
      const marcAposMover = movido?.updated_at ?? null;
      // N61: o sistema tinha um toast "Desfazer" completo (toast.undo em
      // features/notifications/components/ToastWithUndo) sem nenhum emissor.
      // Arrastar a OS entre colunas e a acao mais destrutiva por engano no
      // Kanban: aqui o desfazer volta pelo mesmo jobsService.updateStatus da
      // ida, entao revalida a transicao reversa, reescreve as carimbacoes de
      // tempo e resincroniza o Bitrix24 - nao e um update cru.
      undoToast.undo(`Job movido para "${getStatusLabel(targetStatus)}"`, () => {
        jobsService
          .updateStatus(draggedJob.id, currentStatus, undefined, {
            expectedUpdatedAt: marcAposMover,
            // A.18.75: o arrasto tambem devolve cronometro e operador — sem o
            // restore a OS voltava de coluna carregando actual_start_time.
            restore: {
              actual_start_time: draggedJob.actual_start_time ?? null,
              actual_end_time: draggedJob.actual_end_time ?? null,
              operator_id: draggedJob.operator_id ?? null,
            },
          })
          .then(() => {
            toast.success(`Job devolvido para "${getStatusLabel(currentStatus)}"`);
            onJobsUpdate();
          })
          .catch(() => {
            toast.error('Nao foi possivel desfazer a mudanca de status');
            onJobsUpdate();
          });
      });
      onJobsUpdate();
    } catch (error) {
      // JobConflictError: outra pessoa salvou a OS entre o carregamento da
      // tela e o arrasto. Mostrar o motivo real e recarregar evita que o
      // cartao fique num estado que o banco nao tem.
      if (error instanceof JobConflictError) {
        toast.error('OS alterada por outra pessoa', { description: error.message });
        onJobsUpdate();
      } else {
        toast.error('Erro ao atualizar status');
      }
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDragCancel = useCallback(() => setActiveJob(null), []);

  return {
    activeJob, isUpdating,
    handleDragStart, handleDragOver, handleDragEnd, handleDragCancel,
  };
}

function getStatusLabel(status: JobStatus): string {
  const labels: Record<JobStatus, string> = {
    'queue': 'Na Fila',
    'ready': 'No Jeito',
    'scheduled': 'Agendado',
    'production': 'Em Produção',
    'finished': 'Finalizado',
    'paused': 'Pausado',
    'cancelled': 'Cancelado',
    'delayed': 'Atrasado',
    'rework': 'Retrabalho',
    'buffer': 'Buffer',
    'packaging': 'Embalagem',
  };
  return labels[status] || status;
}
