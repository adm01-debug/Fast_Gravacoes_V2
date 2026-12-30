import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { createAppError } from '@/lib/errorHandling';
import { logger } from '@/lib/logger';
import { QUERY_KEYS } from '@/lib/queryConfig';
import { machinesService, type MachineInput } from '../services/machinesService';

const MACHINE_WRITE_CONTEXT = { entity: 'machines', operation: 'write' };

/**
 * A.4.6: escrita do parque de máquinas pela interface (criar, editar,
 * desativar/apagar). A policy do banco já restringe a coordinator/manager/admin;
 * aqui só traduzimos a falha em mensagem e recarregamos as listas que dependem
 * de `machines` (escalonamento, TPM, OEE).
 */
function useInvalidateMachines() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MACHINES });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MACHINES_ALL });
    queryClient.invalidateQueries({ queryKey: ['maintenance-records'] });
  };
}

export function useMachineMutations() {
  const invalidate = useInvalidateMachines();

  const create = useMutation({
    mutationFn: (input: MachineInput) => machinesService.create(input),
    onSuccess: (machine) => {
      invalidate();
      toast.success(`Máquina ${machine.code} criada`);
    },
    onError: (error) => {
      logger.error('Falha ao criar máquina', error, 'useMachineMutations');
      toast.error(createAppError(error, MACHINE_WRITE_CONTEXT).message);
    },
  });

  const update = useMutation({
    mutationFn: ({ id, ...input }: Partial<MachineInput> & { id: string }) =>
      machinesService.update(id, input),
    onSuccess: (machine) => {
      invalidate();
      toast.success(`Máquina ${machine.code} atualizada`);
    },
    onError: (error) => {
      logger.error('Falha ao atualizar máquina', error, 'useMachineMutations');
      toast.error(createAppError(error, MACHINE_WRITE_CONTEXT).message);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => machinesService.remove(id),
    onSuccess: (_result, _id, _ctx) => {
      invalidate();
    },
    onError: (error) => {
      logger.error('Falha ao remover máquina', error, 'useMachineMutations');
      toast.error(createAppError(error, MACHINE_WRITE_CONTEXT).message);
    },
  });

  return { create, update, remove };
}
