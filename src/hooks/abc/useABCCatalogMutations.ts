import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { useContext } from 'react';
import { AuthContext } from '@/features/auth';
import { ABC_ERROR_CONTEXT } from './types';

/**
 * Cadastro das duas tabelas-base do custeio ABC (abc_activities e
 * abc_cost_pools). Antes disto o catalogo so existia via SQL: sem atividade e
 * sem pool, taxa e custo por job nao tem onde ser lancados.
 *
 * As policies `Coordinators can manage activities` / `... cost pools` liberam
 * escrita apenas para o papel coordinator — a autorizacao real continua sendo
 * a policy; `podeGerenciarCatalogo` so evita oferecer botao que vai falhar.
 */

export interface ABCActivityInput {
  name: string;
  description: string | null;
  /** Direcionador usado por useABCMutations.calculateJobCost; valor fora da lista cai no default (quantidade 1). */
  cost_driver: string;
  technique_id: string | null;
}

export interface ABCCostPoolInput {
  name: string;
  description: string | null;
  pool_type: string;
  monthly_budget: number;
}

const SEM_LINHA_ATIVIDADE = 'Nenhuma atividade foi gravada. Verifique sua permissão (papel coordinator).';
const SEM_LINHA_POOL = 'Nenhum pool foi gravado. Verifique sua permissão (papel coordinator).';

export function useABCCatalogMutations() {
  const queryClient = useQueryClient();
  // useAuth() lanca fora do AuthProvider e useABCCosts tambem roda em arvores
  // sem provider (useKPIs). Sem papel conhecido o catalogo fica em leitura, que
  // e o lado seguro: a autorizacao real e a policy.
  const auth = useContext(AuthContext);

  const invalidarAtividades = () => {
    void queryClient.invalidateQueries({ queryKey: ['abc-activities'] });
  };

  const invalidarPools = () => {
    void queryClient.invalidateQueries({ queryKey: ['abc-cost-pools'] });
  };

  const createActivity = useMutation({
    mutationFn: async (input: ABCActivityInput) => {
      const { data, error } = await supabase
        .from('abc_activities')
        .insert({ ...input, is_active: true })
        .select('id')
        .maybeSingle();
      if (error) throw error;
      // Update/insert em linha invisivel pela policy volta sem erro e sem
      // linha: sem exigir o id de volta a tela confirmaria uma gravacao que
      // nunca aconteceu.
      if (!data) throw new Error(SEM_LINHA_ATIVIDADE);
      return data.id;
    },
    onSuccess: () => {
      invalidarAtividades();
      toast.success('Atividade criada');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao criar atividade', ABC_ERROR_CONTEXT.activities);
    },
  });

  const updateActivity = useMutation({
    mutationFn: async ({ id, ...input }: ABCActivityInput & { id: string }) => {
      const { data, error } = await supabase
        .from('abc_activities')
        .update({ ...input, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(SEM_LINHA_ATIVIDADE);
    },
    onSuccess: () => {
      invalidarAtividades();
      toast.success('Atividade atualizada');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao atualizar atividade', ABC_ERROR_CONTEXT.activities);
    },
  });

  /**
   * Desativacao em vez de DELETE: abc_job_costs referencia activity_id com
   * ON DELETE NO ACTION, entao apagar a atividade quebraria o historico de
   * custo ja apurado.
   */
  const deactivateActivity = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('abc_activities')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(SEM_LINHA_ATIVIDADE);
    },
    onSuccess: () => {
      invalidarAtividades();
      toast.success('Atividade desativada');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao desativar atividade', ABC_ERROR_CONTEXT.activities);
    },
  });

  const createCostPool = useMutation({
    mutationFn: async (input: ABCCostPoolInput) => {
      const { data, error } = await supabase
        .from('abc_cost_pools')
        .insert({ ...input, is_active: true })
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(SEM_LINHA_POOL);
      return data.id;
    },
    onSuccess: () => {
      invalidarPools();
      toast.success('Pool de custo criado');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao criar pool de custo', ABC_ERROR_CONTEXT.pools);
    },
  });

  const updateCostPool = useMutation({
    mutationFn: async ({ id, ...input }: ABCCostPoolInput & { id: string }) => {
      const { data, error } = await supabase
        .from('abc_cost_pools')
        .update({ ...input, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(SEM_LINHA_POOL);
    },
    onSuccess: () => {
      invalidarPools();
      toast.success('Pool de custo atualizado');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao atualizar pool de custo', ABC_ERROR_CONTEXT.pools);
    },
  });

  /** Mesmo motivo da atividade: abc_job_costs referencia cost_pool_id sem cascade. */
  const deactivateCostPool = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase
        .from('abc_cost_pools')
        .update({ is_active: false, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(SEM_LINHA_POOL);
    },
    onSuccess: () => {
      invalidarPools();
      toast.success('Pool de custo desativado');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao desativar pool de custo', ABC_ERROR_CONTEXT.pools);
    },
  });

  return {
    podeGerenciarCatalogo: auth?.isCoordinator ?? false,
    isSavingCatalog:
      createActivity.isPending ||
      updateActivity.isPending ||
      deactivateActivity.isPending ||
      createCostPool.isPending ||
      updateCostPool.isPending ||
      deactivateCostPool.isPending,
    createActivity,
    updateActivity,
    deactivateActivity,
    createCostPool,
    updateCostPool,
    deactivateCostPool,
  };
}
