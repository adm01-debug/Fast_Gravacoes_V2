import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { defaultQueryOptions, STALE_TIMES } from '@/lib/queryConfig';

/** AT.46b: fator padrao caso a linha de abc_settings ainda nao exista. */
export const FATOR_MAO_DE_OBRA_PADRAO = 1.2;

export interface ABCSettings {
  labor_hours_factor: number;
}

const LINHA_UNICA = '00000000-0000-0000-0000-000000000001';

/**
 * Parametros do custo ABC. Hoje so o fator de mao de obra - antes era 1,2
 * fixo no codigo (useABCMutations), agora e dado editavel pela coordenacao.
 */
export function useABCSettings() {
  const queryClient = useQueryClient();

  const { data, isLoading, error } = useQuery({
    queryKey: ['abc-settings'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('abc_settings')
        .select('labor_hours_factor')
        .eq('id', LINHA_UNICA)
        .maybeSingle();

      if (error) throw error;
      return {
        labor_hours_factor: Number(data?.labor_hours_factor ?? FATOR_MAO_DE_OBRA_PADRAO),
      } satisfies ABCSettings;
    },
    staleTime: STALE_TIMES.STATIC,
    ...defaultQueryOptions,
  });

  const updateSettings = useMutation({
    mutationFn: async (novo: ABCSettings) => {
      const { error } = await supabase
        .from('abc_settings')
        .upsert(
          { id: LINHA_UNICA, labor_hours_factor: novo.labor_hours_factor, updated_at: new Date().toISOString() },
          { onConflict: 'id' },
        );
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['abc-settings'] });
      toast.success('Parametros do custo ABC atualizados');
    },
    onError: (err) => {
      showErrorToast(err, 'Erro ao salvar os parametros do custo ABC');
    },
  });

  return {
    settings: data ?? { labor_hours_factor: FATOR_MAO_DE_OBRA_PADRAO },
    isLoading,
    error,
    updateSettings,
  };
}
