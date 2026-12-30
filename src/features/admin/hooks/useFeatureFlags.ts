import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useCallback } from 'react';
import { toast } from 'sonner';

export interface FeatureFlag {
  id: string;
  name: string;
  description: string | null;
  is_enabled: boolean;
  rules: Record<string, unknown> | null;
}

/**
 * Hook to manage and access runtime Feature Flags.
 * Contributes to Observability and Operationality 10/10.
 */
export function useFeatureFlags() {
  const { data: flags, isLoading } = useQuery({
    // A.19.2: o FeatureFlagsContext guarda NESTA MESMA query um Record<string,
    // boolean>; os dois shapes no mesmo cache faziam `flags.map` virar
    // undefined e derrubar o ProtectedRoute com "Cannot read properties of
    // undefined (reading 'get')" em toda rota. Chave propria, invalidacao por
    // prefixo continua valendo.
    queryKey: ['feature-flags', 'admin'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('feature_flags')
        .select('*');
      
      if (error) throw error;
      
      const flagMap = new Map<string, boolean>();
      data?.forEach(flag => flagMap.set(flag.name, !!flag.is_enabled));
      return { raw: data as FeatureFlag[], map: flagMap };
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const isEnabled = useCallback((flagName: string, defaultValue = false) => {
    if (!flags?.map) return defaultValue;
    return flags.map.get(flagName) ?? defaultValue;
  }, [flags]);

  const queryClient = useQueryClient();

  // Antes nao havia como alterar uma flag pela interface: a tabela existia e o
  // hook lia, mas ninguem escrevia. O painel de monitoramento usa esta mutacao.
  const setFlagMutation = useMutation({
    mutationFn: async ({ name, enabled }: { name: string; enabled: boolean }) => {
      const { error } = await supabase
        .from('feature_flags')
        .update({ is_enabled: enabled, updated_at: new Date().toISOString() })
        .eq('name', name);
      if (error) throw error;
    },
    onSuccess: (_data, variavel) => {
      void queryClient.invalidateQueries({ queryKey: ['feature-flags'] });
      toast.success(`Flag "${variavel.name}" ${variavel.enabled ? 'ativada' : 'desativada'}`);
    },
    onError: (erro: Error) => {
      toast.error('Nao foi possivel alterar a flag', { description: erro.message });
    },
  });

  // Sem criacao pela interface, uma tela nova nao podia ser ligada/desligada:
  // o menu consulta nomes (gamification, energyDashboard...) que precisam
  // existir na tabela para o painel alcancar.
  const createFlagMutation = useMutation({
    mutationFn: async ({ name, description, enabled }: { name: string; description?: string; enabled: boolean }) => {
      const { error } = await supabase
        .from('feature_flags')
        .insert({ name: name.trim(), description: description?.trim() || null, is_enabled: enabled });
      if (error) throw error;
    },
    onSuccess: (_d, variavel) => {
      void queryClient.invalidateQueries({ queryKey: ['feature-flags'] });
      toast.success(`Flag "${variavel.name}" cadastrada`);
    },
    onError: (erro: Error) => {
      toast.error('Nao foi possivel cadastrar a flag', { description: erro.message });
    },
  });

  return {
    flags: flags?.raw || [],
    isLoading,
    isEnabled,
    setFlag: (name: string, enabled: boolean) => setFlagMutation.mutate({ name, enabled }),
    isUpdating: setFlagMutation.isPending,
    createFlag: (flag: { name: string; description?: string; enabled: boolean }) => createFlagMutation.mutate(flag),
    isCreating: createFlagMutation.isPending,
  };
}
