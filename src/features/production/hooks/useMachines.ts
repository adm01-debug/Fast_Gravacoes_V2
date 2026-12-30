import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createAppError } from '@/lib/errorHandling';
import { QUERY_KEYS, STALE_TIMES } from '@/lib/queryConfig';
import { machinesService } from '../services/machinesService';
import { useRealtimeChannel } from '@/lib/realtimeChannel';

const MACHINES_ERROR_CONTEXT = { entity: 'machines', operation: 'fetch' };

export function useMachines() {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: QUERY_KEYS.MACHINES,
    queryFn: async () => {
      try {
        return await machinesService.getActive();
      } catch (error) {
        throw createAppError(error, MACHINES_ERROR_CONTEXT);
      }
    },
    staleTime: STALE_TIMES.STATIC,
  });

  useRealtimeChannel('machines-changes', [{ table: 'machines' }], () => {
    // A.2.3: prefixo ['machines'] — atinge 'active' (aqui) e 'all' (tela de
    // agendamento). Invalidar só QUERY_KEYS.MACHINES deixava o agendamento velho.
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MACHINES_ROOT });
  });

  return query;
}
