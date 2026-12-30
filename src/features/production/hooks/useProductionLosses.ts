import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useAuth } from '@/features/auth';
import { logger } from '@/lib/logger';
import { fetchAllRows } from '@/lib/fetchAllRows';

export interface ProductionLoss {
  id: string;
  job_id: string;
  quantity: number;
  operator_id?: string | null;
  notes?: string | null;
  created_at: string;
  shift?: string | null;
  loss_type?: 'availability' | 'performance' | 'quality';
}

interface ExtendedProductionLoss extends ProductionLoss {
  operator_name: string | null;
  job: {
    order_number: string;
    client: string | null;
    machine_id: string | null;
    technique_id: string | null;
  } | null;
}

export function useProductionLosses(jobId?: string, filters?: { shift?: string; startDate?: string; endDate?: string; machineId?: string; techniqueId?: string }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const { data: losses, isLoading } = useQuery({
    queryKey: ['production-losses', jobId, filters],
    queryFn: async () => {
      let query = supabase.from('production_losses').select('*, job:jobs(order_number, client, machine_id, technique_id)');
      
      if (jobId) {
        query = query.eq('job_id', jobId);
      }
      
      if (filters?.shift && filters.shift !== 'all') {
        query = query.eq('shift', filters.shift);
      }
      
      if (filters?.startDate) {
        query = query.gte('created_at', filters.startDate);
      }
      
      if (filters?.endDate) {
        query = query.lte('created_at', filters.endDate);
      }

      // A.2.47: o PostgREST corta em 1000 linhas sem erro — perdas de um
      // período longo voltavam incompletas e o total do OEE saía errado.
      const pagedQuery = query
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      const data = (await fetchAllRows(
        (offset, limit) => pagedQuery.range(offset, offset + limit - 1),
      )) as unknown as Omit<ExtendedProductionLoss, 'operator_name'>[];

      // Client-side filtering for machine and technique since they are in the related job table
      let filteredData = data;
      
      if (filters?.machineId && filters.machineId !== 'all') {
        filteredData = filteredData.filter((l) => l.job?.machine_id === filters.machineId);
      }
      
      if (filters?.techniqueId && filters.techniqueId !== 'all') {
        filteredData = filteredData.filter((l) => l.job?.technique_id === filters.techniqueId);
      }

      // production_losses não tem FK para profiles: o embed profiles(full_name)
      // devolve PGRST200 e derruba a query inteira. Buscamos os nomes em consulta
      // separada por id; se ela falhar, a lista mantém o fallback na UI.
      const operatorIds = Array.from(
        new Set(filteredData.map((l) => l.operator_id).filter((id): id is string => Boolean(id)))
      );
      const nameById = new Map<string, string | null>();
      if (operatorIds.length > 0) {
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select('id, full_name')
          .in('id', operatorIds);

        if (profilesError) {
          logger.warn('Falha ao buscar nomes dos operadores das perdas', profilesError, 'useProductionLosses');
        } else {
          for (const profile of profiles ?? []) {
            nameById.set(profile.id, profile.full_name);
          }
        }
      }

      return filteredData.map((loss) => ({
        ...loss,
        operator_name: loss.operator_id ? nameById.get(loss.operator_id) ?? null : null,
      }));
    },
    enabled: true,
  });

  const recordLoss = useMutation({
    mutationFn: async (data: Omit<ProductionLoss, 'id' | 'created_at'>) => {
      // Resolve shift before insert to avoid a follow-up UPDATE
      let shift = data.shift;
      if (!shift) {
        const { data: job } = await supabase
          .from('jobs')
          .select('start_time, actual_start_time')
          .eq('id', data.job_id)
          .single();
        const timeToUse = job?.actual_start_time || job?.start_time;
        if (timeToUse) {
          const hour = timeToUse.includes('T')
            ? new Date(timeToUse).getHours()
            : parseInt(timeToUse.split(':')[0], 10);
          if (hour >= 7 && hour < 15) shift = '1';
          else if (hour >= 15 && hour < 23) shift = '2';
          else shift = '3';
        }
      }

      // Detalhe e contador na mesma transação: o trigger
      // trg_production_losses_contador (migration 20261129210000) chama
      // public.increment_job_lost_pieces dentro deste INSERT. Se o insert falhar,
      // jobs.lost_pieces não muda e a nova tentativa não conta em dobro.
      const { data: result, error } = await supabase
        .from('production_losses')
        .insert({ ...data, shift, operator_id: data.operator_id ?? user?.id ?? null })
        .select()
        .single();

      if (error) throw error;

      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['production-losses'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      toast.success('Perda registrada com sucesso');
    },
    onError: () => {
      toast.error('Erro ao registrar perda. Tente novamente.');
    }
  });

  return {
    losses,
    isLoading,
    recordLoss: recordLoss.mutate,
      recordLossAsync: recordLoss.mutateAsync,
      isRecording: recordLoss.isPending,
  };
}
