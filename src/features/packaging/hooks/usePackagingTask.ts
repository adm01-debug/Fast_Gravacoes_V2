import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { packagingService } from '../services/packagingService';
import type {
  DefectTriageForm,
  PackagingRegisterForm,
  PackagingTaskStatus,
} from '../types/packaging.schema';

export function usePackagingTask(taskId: string | null) {
  const queryClient = useQueryClient();

  const requireTaskId = (): string => {
    if (!taskId) throw new Error('Tarefa não selecionada');
    return taskId;
  };

  const taskQuery = useQuery({
    queryKey: ['packaging-task', taskId],
    queryFn: () => (taskId ? packagingService.getTask(taskId) : null),
    enabled: !!taskId,
    staleTime: 30_000,
  });

  const defectsQuery = useQuery({
    queryKey: ['packaging-task-defects', taskId],
    queryFn: () => (taskId ? packagingService.listDefects(taskId) : []),
    enabled: !!taskId,
    staleTime: 30_000,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['packaging-tasks'] });
    queryClient.invalidateQueries({ queryKey: ['packaging-task', taskId] });
    queryClient.invalidateQueries({ queryKey: ['packaging-task-defects', taskId] });
    queryClient.invalidateQueries({ queryKey: ['packaging-audit-timeline', taskId] });
  };

  // Canal compartilhado (registry). A aba de defeitos precisa mostrar o que
  // outra pessoa registrou na mesma tarefa sem recarregar a pagina; o filtro e
  // por `packaging_task_id`, entao o nome carrega o id. Sem tarefa, nada e
  // inscrito.
  // O mesmo INSERT em `packaging_defects` tambem altera a propria tarefa na
  // mesma transacao (rejected/approved_quantity, loss_reason e status ->
  // `on_hold` se o defeito e critico), por isso o handler reusa `invalidate()`:
  // invalidar so a lista deixaria o cabecalho e o botao de envio com dado
  // velho ao lado da lista fresca.
  useRealtimeChannel(
    taskId ? `packaging-task-defects-${taskId}` : 'packaging-task-defects-sem-tarefa',
    taskId ? [{ event: '*', table: 'packaging_defects', filter: `packaging_task_id=eq.${taskId}` }] : [],
    () => {
      invalidate();
    },
  );

  const assign = useMutation({
    mutationFn: () => packagingService.assignToMe(requireTaskId()),
    onSuccess: () => {
      toast.success('Tarefa assumida');
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao assumir tarefa'),
  });

  const changeStatus = useMutation({
    mutationFn: (
      input: PackagingTaskStatus | { status: PackagingTaskStatus; delay_reason?: string; delay_category?: string; was_overdue?: boolean },
    ) => {
      if (typeof input === 'string') return packagingService.updateStatus(requireTaskId(), input);
      const { status, ...extra } = input;
      return packagingService.updateStatus(requireTaskId(), status, extra);
    },
    onSuccess: () => {
      toast.success('Status atualizado');
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao atualizar status'),
  });

  // Libera tarefa em espera (on_hold) de volta ao fluxo. A observação é
  // obrigatória e vai para `notes` no mesmo UPDATE do status, para o audit_log
  // registrar quem liberou, quando e por quê. Não usa
  // `packagingService.updateStatus` porque ele não persiste `notes`.
  const releaseHold = useMutation({
    mutationFn: async (input: {
      status: Extract<PackagingTaskStatus, 'in_triage' | 'packaging'>;
      notes: string;
    }) => {
      const id = requireTaskId();
      const note = input.notes.trim();
      if (!note) throw new Error('Informe a observação da liberação');
      const current = taskQuery.data?.notes?.trim();
      const entry = `Liberação da espera: ${note}`;
      const { error } = await supabase
        .from('packaging_tasks')
        .update({ status: input.status, notes: current ? `${current}\n${entry}` : entry })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Tarefa liberada');
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao liberar tarefa'),
  });

  const registerPackaging = useMutation({
    mutationFn: (values: PackagingRegisterForm) => packagingService.registerPackaging(requireTaskId(), values),
    onSuccess: () => {
      toast.success('Embalagem registrada');
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao registrar embalagem'),
  });

  const recordDefect = useMutation({
    mutationFn: (form: DefectTriageForm & { requestId?: string }) =>
      packagingService.recordDefect(requireTaskId(), form),
    onSuccess: () => {
      toast.success('Defeito registrado');
      invalidate();
    },
    onError: (err: Error) => toast.error(err.message || 'Erro ao registrar defeito'),
  });

  return {
    task: taskQuery.data ?? null,
    defects: defectsQuery.data ?? [],
    isLoading: taskQuery.isLoading || defectsQuery.isLoading,
    assign,
    changeStatus,
    releaseHold,
    registerPackaging,
    recordDefect,
  };
}
