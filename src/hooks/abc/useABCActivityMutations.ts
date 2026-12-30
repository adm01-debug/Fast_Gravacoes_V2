import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { ABC_ERROR_CONTEXT } from './types';

/** Campos de `abc_activities` que a tela preenche; o resto tem default no banco. */
export interface ABCActivityInput {
  name: string;
  description: string | null;
  cost_driver: string;
  technique_id: string | null;
}

// A policy "Coordinators can manage activities" (ALL) exige
// app_private.has_role(uid, 'coordinator'), que e estrita: admin sem o papel
// coordenador nao passa. Escrita barrada por RLS volta 204 com 0 linhas e sem
// erro, entao cada mutation confere a linha afetada antes de dizer que gravou.
const SEM_LINHA_AFETADA = 'Nenhuma atividade foi gravada. Verifique sua permissão (papel de coordenador).';

export function useABCActivityMutations() {
  const queryClient = useQueryClient();

  const invalidarAtividades = () => {
    queryClient.invalidateQueries({ queryKey: ['abc-activities'] });
  };

  const createActivity = useMutation({
    mutationFn: async (input: ABCActivityInput) => {
      const { data, error } = await supabase
        .from('abc_activities')
        .insert(input)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(SEM_LINHA_AFETADA);
      return data.id as string;
    },
    onSuccess: () => {
      invalidarAtividades();
      toast.success('Atividade cadastrada. Configure a taxa para ela entrar no custo.');
    },
    onError: (error: unknown) => {
      showErrorToast(error, 'Erro ao cadastrar atividade', ABC_ERROR_CONTEXT.activities);
    },
  });

  const updateActivity = useMutation({
    mutationFn: async ({ id, ...input }: ABCActivityInput & { id: string }) => {
      const { data, error } = await supabase
        .from('abc_activities')
        .update(input)
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(SEM_LINHA_AFETADA);
      return data.id as string;
    },
    onSuccess: () => {
      invalidarAtividades();
      toast.success('Atividade atualizada.');
    },
    onError: (error: unknown) => {
      showErrorToast(error, 'Erro ao atualizar atividade', ABC_ERROR_CONTEXT.activities);
    },
  });

  // Desativacao em vez de DELETE: abc_job_costs.activity_id referencia a
  // atividade com ON DELETE NO ACTION, logo apagar quebraria o custo ja
  // apurado. is_active = false tira a atividade da leitura e dos calculos.
  const deactivateActivity = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('abc_activities')
        .update({ is_active: false })
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(SEM_LINHA_AFETADA);
      return data.id as string;
    },
    onSuccess: () => {
      invalidarAtividades();
      toast.success('Atividade desativada. O custo já apurado continua no histórico.');
    },
    onError: (error: unknown) => {
      showErrorToast(error, 'Erro ao desativar atividade', ABC_ERROR_CONTEXT.activities);
    },
  });

  return { createActivity, updateActivity, deactivateActivity };
}
