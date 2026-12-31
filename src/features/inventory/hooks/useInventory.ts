/* eslint-disable react-hooks/exhaustive-deps --
   Dependências intencionalmente omitidas: incluí-las causaria loops
   infinitos, invalidação excessiva de cache ou recomputação em cada
   render. Callbacks/valores externos são estáveis por contrato. */
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetchAllRows';
import { toast } from 'sonner';
import { showErrorToast, motivoDeRegraDoBanco } from '@/lib/errorHandling';
import { subDays, isAfter, parseISO } from 'date-fns';
import { useMemo } from 'react';
import { useAuth, useRBAC } from '@/features/auth';
import { useRealtimeChannel } from '@/lib/realtimeChannel';
import { toInventoryItemRow, type InventoryItemFormData } from '../types/inventory.schema';
import { queryKeys } from '@/lib/queryKeys';


export type InventoryCategory = 'ink' | 'screen' | 'solvent' | 'consumable' | 'other' | string;

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  current_stock: number;
  unit: string;
  min_stock_level: number;
  location: string | null;
  specification: string | null;
  price_per_unit: number;
  created_at: string;
  updated_at: string;
  daily_usage_avg?: number;
  days_of_supply?: number;
  /** Etapa 281: item desativado sai de linha sem perder o historico. */
  is_active?: boolean;
  deactivated_at?: string | null;
  deactivated_by?: string | null;
}

export interface InventoryMovement {
  id: string;
  item_id: string;
  user_id: string | null;
  type: 'IN' | 'OUT' | 'ADJUST' | 'TRANSFER';
  quantity: number;
  reason: string | null;
  from_location: string | null;
  to_location: string | null;
  job_id: string | null;
  created_at: string;
}

export function useInventory() {
  const queryClient = useQueryClient();
  // A.5.24: entrada/saida lancada por outra pessoa invalida a lista, senao o
  // chao de fabrica pede material que ja chegou.
  useRealtimeChannel('inventory-items-changes', [{ table: 'inventory_items' }], () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items });
  });
  useRealtimeChannel('inventory-movements-changes', [{ table: 'inventory_movements' }], () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.inventory.movements });
    queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items });
  });
  const { user } = useAuth();
  const isAuthenticated = Boolean(user?.id);
  // A policy `Inventory items managed by managers/coordinators` so permite
  // escrever com admin, manager ou coordinator. Oferecer o formulario a quem
  // nao pode produziria erro de RLS no envio.
  const { isAdmin, isManager, isCoordinator, hasPermission } = useRBAC();
  // O cargo libera o formulario; a permissao `inventory:delete` (que na pratica
  // cobre desativar/reativar, porque apagar quebraria o historico) pode ser
  // retirada de um coordenador sem tirar dele a edicao do catalogo.
  const canManageItems = isAdmin || isManager || isCoordinator;
  const canDeactivateItems = canManageItems && hasPermission('inventory:delete');

  const itemsQuery = useQuery({
    queryKey: queryKeys.inventory.items,
    queryFn: async () => {
      // Paginado: inventory_items passando de 1000 truncaria silenciosamente
      // (cap do PostgREST) e o estoque sumiria da tela.
      const query = supabase.from('inventory_items').select('*').order('name').order('id');
      const rows = await fetchAllRows((o, l) => query.range(o, o + l - 1));
      return rows as InventoryItem[];
    },
    enabled: isAuthenticated,
  });

  const calculateAIIntelligence = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('calculate-inventory-intelligence');
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items });
      toast.success('IA Recalibrada');
    },
    onError: (error: unknown) => {
      showErrorToast(error instanceof Error ? error : new Error(String(error)), 'Erro ao recalibrar IA');
    },
  });

  // Etapa 280: o catalogo era somente leitura — `InventoryPage` trazia o
  // comentario "Botao Novo Item removido: nao havia acao/modal de criacao".
  const createItemMutation = useMutation({
    mutationFn: async (form: InventoryItemFormData) => {
      // O insert volta sem erro e sem linha quando a policy esconde o registro:
      // sem exigir o id de volta a tela confirmaria um cadastro que nao houve.
      const { data, error } = await supabase
        .from('inventory_items')
        .insert([toInventoryItemRow(form)])
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        throw new Error('Nenhum item foi criado. Verifique sua permissão (admin, gestor ou coordenador).');
      }
      return data.id as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items });
      toast.success('Item cadastrado. O saldo começa em zero e sobe pelas movimentações.');
    },
    onError: (error: unknown) => {
      showErrorToast(error instanceof Error ? error : new Error(String(error)), 'Erro ao cadastrar item');
    },
  });

  const movementsQuery = useInventoryMovements();
  const movements = movementsQuery.data || [];

  const stats = useMemo(() => {
    const now = new Date();
    const last24h = subDays(now, 1);
    const recentMovements = movements.filter(m => m.created_at && isAfter(parseISO(m.created_at), last24h));
    const totalValue = (itemsQuery.data || []).reduce((sum, item) => sum + (item.current_stock * (item.price_per_unit || 0)), 0);
    return { movementsCount24h: recentMovements.length, inventoryValue: totalValue };
  }, [movements, itemsQuery.data]);

  // Edicao do item de catalogo (etapa 281, parte de editar). `current_stock`
  // nao entra pelo mesmo motivo do cadastro: o saldo vem das movimentacoes.
  const updateItemMutation = useMutation({
    mutationFn: async ({ id, form }: { id: string; form: InventoryItemFormData }) => {
      // Mesmo cuidado do insert: update escondido pela policy volta sem erro e
      // sem linha, e a tela confirmaria uma edicao que nao houve.
      const { data, error } = await supabase
        .from('inventory_items')
        .update(toInventoryItemRow(form))
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        throw new Error('Nenhum item foi alterado. Verifique sua permissão (admin, gestor ou coordenador).');
      }
      return data.id as string;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items });
      toast.success('Item atualizado.');
    },
    onError: (error: unknown) => {
      showErrorToast(error instanceof Error ? error : new Error(String(error)), 'Erro ao atualizar item');
    },
  });

  // Etapa 281 -- desativar em vez de excluir. inventory_movements aponta para
  // o item; apagar a linha quebraria o historico de consumo. A trilha
  // (quem desativou e quando) fica na propria linha para a auditoria.
  const setItemActiveMutation = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { data, error } = await supabase
        .from('inventory_items')
        .update({
          is_active: active,
          deactivated_at: active ? null : new Date().toISOString(),
          deactivated_by: active ? null : (user?.id ?? null),
        })
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        throw new Error('Nenhum item foi alterado. Verifique sua permissão (admin, gestor ou coordenador).');
      }
      return data.id as string;
    },
    onSuccess: (_id, variaveis) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items });
      toast.success(variaveis.active ? 'Item reativado.' : 'Item desativado.');
    },
    onError: (error: unknown) => {
      showErrorToast(error instanceof Error ? error : new Error(String(error)), 'Erro ao alterar o item');
    },
  });

  const createMovementMutation = useMutation({
    mutationFn: async (movement: Omit<InventoryMovement, 'id' | 'created_at' | 'user_id'>) => {
      // Quantidade não positiva inverteria o sinal do saldo.
      if (!Number.isFinite(movement.quantity) || movement.quantity <= 0) {
        throw new Error('A quantidade do movimento precisa ser maior que zero.');
      }

      // Validação de segurança: estoque insuficiente
      if (movement.type === 'OUT') {
        const { data: item, error: itemError } = await supabase
          .from('inventory_items')
          .select('current_stock, name')
          .eq('id', movement.item_id)
          .single();
        
        if (itemError) throw itemError;
        if (item.current_stock < movement.quantity) {
          throw new Error(`Estoque insuficiente de ${item.name} para realizar esta saída.`);
        }
      }

      if (!user?.id) throw new Error('Sessão expirada. Faça login novamente.');

      const { data, error } = await supabase
        .from('inventory_movements')
        .insert([{ ...movement, user_id: user.id }])
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items });
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.movements });
      toast.success('Movimentação registrada');
    },
    onError: (error: unknown) => {
      // O banco recusa a movimentação com o motivo pronto (item, quantidade e
      // saldo); o rótulo genérico só entra quando não há motivo de negócio.
      showErrorToast(error, motivoDeRegraDoBanco(error) ?? 'Erro ao registrar movimentação');
    },
  });

  const deleteMovementMutation = useMutation({
    mutationFn: async (movementId: string) => {
      // Sem devolver as linhas apagadas, DELETE barrado por RLS (ou id de
      // outro usuario) tambem responde sem erro: a tela dizia "desfeita" e o
      // saldo continuava com o movimento aplicado.
      const { data, error } = await supabase
        .from('inventory_movements')
        .delete()
        .eq('id', movementId)
        .select('id');
      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error('Nenhuma movimentação foi desfeita. Verifique sua permissão (admin, gestor ou coordenador).');
      }
      return movementId;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items });
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.movements });
      toast.success('Movimentação desfeita');
    },
    onError: (error: unknown) => {
      // O banco recusa a movimentação com o motivo pronto (item, quantidade e
      // saldo); o rótulo genérico só entra quando não há motivo de negócio.
      showErrorToast(error, motivoDeRegraDoBanco(error) ?? 'Erro ao desfazer movimentação');
    },
  });

  const transferItemsMutation = useMutation({
    mutationFn: async ({ fromLocation, toLocation, itemIds }: { fromLocation: string, toLocation: string, itemIds: string[] }) => {
      if (!user?.id) throw new Error('Sessão expirada. Faça login novamente.');
      if (itemIds.length === 0) return 0;

      // F-150: UPDATE do item e INSERT da movimentacao na mesma transacao.
      // Antes, uma falha na segunda escrita deixava o item no local novo sem
      // registro de auditoria.
      const { data: transferidos, error: transferError } = await supabase.rpc('transfer_inventory_items', {
        p_item_ids: itemIds,
        p_from_location: fromLocation,
        p_to_location: toLocation,
      });
      if (transferError) throw transferError;

      return typeof transferidos === 'number' ? transferidos : itemIds.length;
    },
    onSuccess: (transferidos) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items });
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.movements });
      if (transferidos > 0) toast.success(`Transferência concluída: ${transferidos} item(ns)`);
      else toast.info('Nada foi transferido: os itens já estavam no local de destino.');
    },
    onError: (error: unknown) => {
      // A.5.32: a RPC roda em transacao, mas a tela ja podia ter sido desenhada
      // com estado antigo; sem invalidar, o operador via o item no local que a
      // transferencia NAO aplicou.
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.items });
      queryClient.invalidateQueries({ queryKey: queryKeys.inventory.movements });
      showErrorToast(error instanceof Error ? error : new Error(String(error)), 'Erro ao transferir itens');
    },
  });

  return {
    items: itemsQuery.data || [],
    isLoading: itemsQuery.isLoading,
    // Sem expor o erro, quem consome nao distingue "leitura falhou" de
    // "estoque vazio" e acaba afirmando que nao existe material.
    error: itemsQuery.error,
    refetch: itemsQuery.refetch,
    canManageItems,
    canDeactivateItems,
    createItem: createItemMutation.mutateAsync,
    isCreatingItem: createItemMutation.isPending,
    updateItem: updateItemMutation.mutateAsync,
    isUpdatingItem: updateItemMutation.isPending,
    setItemActive: setItemActiveMutation.mutateAsync,
    isTogglingActive: setItemActiveMutation.isPending,
    recordMovement: createMovementMutation.mutateAsync,
    deleteMovement: deleteMovementMutation.mutateAsync,
    transferItems: transferItemsMutation.mutateAsync,
    isTransferring: transferItemsMutation.isPending,
    calculateAI: calculateAIIntelligence.mutate,
    isCalculatingAI: calculateAIIntelligence.isPending,
    stats,
  };
}

export function useInventoryMovements(itemId?: string) {
  const { user } = useAuth();

  return useQuery({
    queryKey: queryKeys.inventory.movementsOf(itemId),
    queryFn: async () => {
      let query = supabase
        .from('inventory_movements')
        .select('*, profiles:user_id (full_name), inventory_items:item_id (name)')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      
      if (itemId) {
        query = query.eq('item_id', itemId);
      }
      
      // N31: sem paginacao o PostgREST corta em max-rows (1000) e o resto do
      // historico sumia sem erro. A saida do ledger tem que ser completa —
      // conferencia de estoque com registro faltando e pior que sem registro.
      const rows = await fetchAllRows((o, l) => query.range(o, o + l - 1));
      return rows;
    },
    enabled: Boolean(user?.id),
  });
}
