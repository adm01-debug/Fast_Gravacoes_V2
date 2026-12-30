import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { showErrorToast } from '@/lib/errorHandling';
import { useRealtimeChannel } from '@/lib/realtimeChannel';

export interface ProductionLot {
  id: string;
  lot_number: string;
  job_id: string | null;
  product_name: string;
  quantity: number;
  produced_quantity: number;
  status: string;
  production_date: string;
  expiration_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  // A.6.5 — exclusao logica: o lote sai das telas, mas movimentos, inspecoes e
  // genealogia continuam no banco (a rastreabilidade responde por uma entrega).
  deleted_at?: string | null;
  deleted_by?: string | null;
  updated_by?: string | null;
  job?: {
    order_number: string;
    client: string;
    product: string;
  };
}

export interface LotComponent {
  id: string;
  lot_id: string;
  component_lot_id: string | null;
  material_id: string | null;
  component_name: string;
  quantity_used: number;
  unit: string | null;
  supplier: string | null;
  id_origem_fornecedor: string | null;
  batch_number: string | null;
  notes: string | null;
  created_at: string;
  component_lot?: ProductionLot | null;
}

export interface LotMovement {
  id: string;
  lot_id: string;
  movement_type: string;
  quantity: number;
  from_location: string | null;
  to_location: string | null;
  job_id: string | null;
  performed_by: string | null;
  performed_by_name: string | null;
  reason: string | null;
  created_at: string;
}

export interface LotQualityInspection {
  id: string;
  lot_id: string;
  inspection_type: string;
  result: string;
  inspector_id: string | null;
  inspector_name: string | null;
  sample_size: number | null;
  defects_found: number;
  notes: string | null;
  photos: string[];
  inspected_at: string;
  created_at: string;
}

export function useProductionLots() {
  const queryClient = useQueryClient();

  // A.5.24: lote produzido em outra tela entra na lista sem recarregar.
  useRealtimeChannel('production-lots-changes', [{ table: 'production_lots' }], () => {
    queryClient.invalidateQueries({ queryKey: ['production-lots'] });
    queryClient.invalidateQueries({ queryKey: ['lot-genealogy'] });
  });

  return useQuery({
    queryKey: ['production-lots'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('production_lots')
        .select(`
          *,
          job:jobs(order_number, client, product)
        `)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as ProductionLot[];
    }
  });
}

export function useLotComponents(lotId: string | null) {
  return useQuery({
    queryKey: ['lot-components', lotId],
    queryFn: async () => {
      if (!lotId) return [];
      const { data, error } = await supabase
        .from('lot_components')
        .select('*')
        .eq('lot_id', lotId)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data as LotComponent[];
    },
    enabled: !!lotId
  });
}

export function useLotMovements(lotId: string | null) {
  return useQuery({
    queryKey: ['lot-movements', lotId],
    queryFn: async () => {
      if (!lotId) return [];
      // A.6.26: o autor (performed_by/performed_by_name) e carimbado por
      // trigger no insert; aqui so lemos o que ficou gravado.
      const { data, error } = await supabase
        .from('lot_movements')
        .select('*')
        .eq('lot_id', lotId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as LotMovement[];
    },
    enabled: !!lotId
  });
}

export function useLotInspections(lotId: string | null) {
  return useQuery({
    queryKey: ['lot-inspections', lotId],
    queryFn: async () => {
      if (!lotId) return [];
      const { data, error } = await supabase
        .from('lot_quality_inspections')
        .select('*')
        .eq('lot_id', lotId)
        .order('inspected_at', { ascending: false });
      if (error) throw error;
      return data as LotQualityInspection[];
    },
    enabled: !!lotId
  });
}

export function useLotGenealogy(lotId: string | null) {
  return useQuery({
    queryKey: ['lot-genealogy', lotId],
    queryFn: async () => {
      if (!lotId) return { parents: [], children: [] };

      // Get components (parents)
      const { data: components, error: compError } = await supabase
        .from('lot_components')
        .select(`
          *,
          component_lot:production_lots!lot_components_component_lot_id_fkey(*)
        `)
        .eq('lot_id', lotId);

      if (compError) throw compError;

      // Get where this lot is used as component (children)
      const { data: usedIn, error: usedError } = await supabase
        .from('lot_components')
        .select(`
          *,
          lot:production_lots!lot_components_lot_id_fkey(*)
        `)
        .eq('component_lot_id', lotId);

      if (usedError) throw usedError;

      return {
        parents: components || [],
        children: usedIn || []
      };
    },
    enabled: !!lotId
  });
}

export function useTraceabilityMutations() {
  const queryClient = useQueryClient();

  // A.5.24: movimento de lote lancado por outra pessoa atualiza a lista.
  useRealtimeChannel('lot-movements-changes', [{ table: 'lot_movements' }], () => {
    queryClient.invalidateQueries({ queryKey: ['lot-movements'] });
    queryClient.invalidateQueries({ queryKey: ['production-lots'] });
  });

  const createLot = useMutation({
    mutationFn: async (data: {
      lot_number: string;
      product_name: string;
      quantity: number;
      job_id?: string;
      production_date?: string;
      expiration_date?: string;
      notes?: string;
    }) => {
      const { error } = await supabase
        .from('production_lots')
        .insert(data);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['production-lots'] });
      toast.success('Lote criado com sucesso');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao criar lote');
    }
  });

  const updateLot = useMutation({
    mutationFn: async ({ id, job, deleted_at, deleted_by, updated_by, ...data }: Partial<ProductionLot> & { id: string }) => {
      // `job` is a joined relation, not a column on `production_lots`.
      void job;
      // A.6.5: deleted_at/deleted_by/updated_by sao carimbados pelo trigger
      // trg_production_lots_audit — o cliente nao os escreve.
      void deleted_at; void deleted_by; void updated_by;
      // UPDATE barrado pela policy volta sem erro e sem linha: sem conferir a
      // linha afetada, a tela confirmaria um bloqueio/quarentena que nao houve.
      const { data: updated, error } = await supabase
        .from('production_lots')
        .update(data)
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!updated) {
        throw new Error('Nenhum lote foi alterado. Verifique sua permissão (coordenador ou gestor).');
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['production-lots'] });
      toast.success('Lote atualizado');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao atualizar lote');
    }
  });

  // AT.28: troca de status so com assinatura eletronica (senha + motivo),
  // validada e aplicada no servidor pela edge apply-signed-lot-status.
  const signLotStatus = useMutation({
    // O retry global de mutation reenviaria a senha e repetiria a assinatura.
    retry: false,
    mutationFn: async (data: { lotId: string; newStatus: string; password: string; reason: string }) => {
      const resposta = await supabase.functions.invoke('apply-signed-lot-status', {
        body: {
          password: data.password,
          reason: data.reason,
          new_status: data.newStatus,
          lot_ids: [data.lotId],
        },
      });

      if (resposta.error) {
        const contexto = (resposta.error as { context?: { json?: () => Promise<{ error?: { message?: string } | string }> } }).context;
        const corpo = contexto?.json ? await contexto.json().catch(() => null) : null;
        const mensagem = typeof corpo?.error === 'string' ? corpo.error : corpo?.error?.message;
        throw new Error(mensagem ?? resposta.error.message);
      }

      const envelope = resposta.data as
        | { ok?: boolean; data?: { applied_ids?: string[]; aborted_ids?: string[] }; error?: { message?: string } }
        | null;
      if (envelope?.ok === false) {
        throw new Error(envelope.error?.message ?? 'Não foi possível aplicar a operação assinada.');
      }

      const appliedIds = envelope?.data?.applied_ids ?? [];
      const abortedIds = envelope?.data?.aborted_ids ?? [];
      return { applied: appliedIds.length > 0, appliedIds, abortedIds };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['production-lots'] });
    }
  });

  // A.6.5 — exclusao logica com trilha (deleted_at/deleted_by carimbados pelo
  // trigger trg_production_lots_audit). Exclusao fisica apagaria a genealogia.
  const deleteLot = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('production_lots')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
        .is('deleted_at', null);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['production-lots'] });
      toast.success('Lote excluído (o histórico de rastreio foi preservado)');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao excluir lote');
    }
  });

  const restoreLot = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('production_lots')
        .update({ deleted_at: null, deleted_by: null })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['production-lots'] });
      toast.success('Lote restaurado');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao restaurar lote');
    }
  });

  const addComponent = useMutation({
    mutationFn: async (data: {
      lot_id: string;
      component_name: string;
      quantity_used: number;
      unit?: string;
      component_lot_id?: string;
      material_id?: string;
      supplier?: string;
      // A.5.17: ligacao com o fornecedor no espelho do Singu V2. Quando vem
      // preenchido, `supplier` e apenas a copia do nome que o trigger mantem.
      id_origem_fornecedor?: string;
      batch_number?: string;
      notes?: string;
    }) => {
      const { error } = await supabase
        .from('lot_components')
        .insert(data);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['lot-components', variables.lot_id] });
      queryClient.invalidateQueries({ queryKey: ['lot-genealogy'] });
      toast.success('Componente adicionado');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao adicionar componente');
    }
  });

  const updateComponent = useMutation({
    mutationFn: async ({ id, lot_id, ...data }: {
      id: string;
      lot_id: string;
      component_name?: string;
      quantity_used?: number;
      unit?: string;
      component_lot_id?: string | null;
      supplier?: string | null;
      id_origem_fornecedor?: string | null;
      batch_number?: string | null;
      notes?: string | null;
    }) => {
      // `lot_id` so serve para invalidar a lista certa; nao e coluna do UPDATE.
      void lot_id;
      // Policy ALL de lot_components exige coordenador ou gestor: barrado, o
      // PostgREST volta 204 sem linha, sem erro. Sem conferir a linha afetada a
      // tela confirmaria uma correcao que nao aconteceu.
      const { data: updated, error } = await supabase
        .from('lot_components')
        .update(data)
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!updated) {
        throw new Error('Nenhum componente foi alterado. Verifique sua permissão (coordenador ou gestor).');
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['lot-components', variables.lot_id] });
      queryClient.invalidateQueries({ queryKey: ['lot-genealogy'] });
      toast.success('Componente atualizado');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao atualizar componente');
    }
  });

  const deleteComponent = useMutation({
    mutationFn: async ({ id }: { id: string; lot_id: string }) => {
      // DELETE barrado pela policy também volta 204 sem linha.
      const { data: deleted, error } = await supabase
        .from('lot_components')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!deleted) {
        throw new Error('Nenhum componente foi excluído. Verifique sua permissão (coordenador ou gestor).');
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['lot-components', variables.lot_id] });
      queryClient.invalidateQueries({ queryKey: ['lot-genealogy'] });
      toast.success('Componente excluído');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao excluir componente');
    }
  });

  const addMovement = useMutation({
    mutationFn: async (data: {
      lot_id: string;
      movement_type: string;
      quantity: number;
      from_location?: string;
      to_location?: string;
      job_id?: string;
      performed_by?: string;
      performed_by_name?: string;
      reason?: string;
    }) => {
      const { error } = await supabase
        .from('lot_movements')
        .insert(data);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['lot-movements', variables.lot_id] });
      toast.success('Movimentação registrada');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao registrar movimentação');
    }
  });

  const addInspection = useMutation({
    mutationFn: async (data: {
      lot_id: string;
      inspection_type: string;
      result: string;
      inspector_name?: string;
      sample_size?: number;
      defects_found?: number;
      notes?: string;
      photos?: string[];
    }) => {
      const { error } = await supabase
        .from('lot_quality_inspections')
        .insert(data);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['lot-inspections', variables.lot_id] });
      toast.success('Inspeção registrada');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao registrar inspeção');
    }
  });

  const updateInspection = useMutation({
    mutationFn: async ({ id, lot_id, ...data }: {
      id: string;
      lot_id: string;
      inspection_type?: string;
      result?: string;
      inspector_name?: string | null;
      sample_size?: number | null;
      defects_found?: number | null;
      notes?: string | null;
      photos?: string[];
    }) => {
      void lot_id;
      // Policy ALL de lot_quality_inspections exige papel ativo: barrado, o
      // PostgREST volta 204 sem linha. Confere a linha antes de confirmar.
      const { data: updated, error } = await supabase
        .from('lot_quality_inspections')
        .update(data)
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!updated) {
        throw new Error('Nenhuma inspeção foi alterada. Verifique sua permissão.');
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['lot-inspections', variables.lot_id] });
      toast.success('Inspeção atualizada');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao atualizar inspeção');
    }
  });

  const deleteInspection = useMutation({
    mutationFn: async ({ id }: { id: string; lot_id: string }) => {
      const { data: deleted, error } = await supabase
        .from('lot_quality_inspections')
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!deleted) {
        throw new Error('Nenhuma inspeção foi excluída. Verifique sua permissão.');
      }
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['lot-inspections', variables.lot_id] });
      toast.success('Inspeção excluída');
    },
    onError: (error) => {
      showErrorToast(error, 'Erro ao excluir inspeção');
    }
  });

  return {
    createLot,
    updateLot,
    signLotStatus,
    deleteLot,
    restoreLot,
    addComponent,
    updateComponent,
    deleteComponent,
    addMovement,
    addInspection,
    updateInspection,
    deleteInspection
  };
}
