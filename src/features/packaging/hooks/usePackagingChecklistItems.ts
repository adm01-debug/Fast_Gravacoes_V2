import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import type { ChecklistItem } from './usePackagingChecklist';

export interface PackagingChecklistItemInput {
  id?: string;
  label: string;
  description?: string | null;
  is_required: boolean;
  item_order: number;
  is_active?: boolean;
}

/** Prefixo compartilhado com usePackagingChecklist: invalidar aqui atualiza o painel da tarefa. */
const ITEMS_KEY = ['packaging-checklist-items'] as const;
const MANAGE_KEY = ['packaging-checklist-items', 'manage'] as const;

/** Catálogo completo (inclui inativos) para a tela de cadastro. */
export function usePackagingChecklistItems() {
  return useQuery<ChecklistItem[]>({
    queryKey: MANAGE_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('packaging_checklist_items')
        .select('id, label, description, is_required, item_order, is_active')
        .order('item_order', { ascending: true });
      if (error) {
        logger.error('usePackagingChecklistItems failed', error, 'packaging');
        throw error;
      }
      return (data ?? []) as ChecklistItem[];
    },
    staleTime: 60_000,
  });
}

export function usePackagingChecklistItemMutations() {
  const qc = useQueryClient();

  const save = useMutation({
    mutationFn: async (input: PackagingChecklistItemInput) => {
      const payload = {
        label: input.label.trim(),
        description: input.description?.trim() || null,
        is_required: input.is_required,
        item_order: input.item_order,
        is_active: input.is_active ?? true,
      };
      if (input.id) {
        const { error } = await supabase
          .from('packaging_checklist_items')
          .update(payload)
          .eq('id', input.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('packaging_checklist_items').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ITEMS_KEY }),
  });

  /** Baixa lógica: mantém o histórico em packaging_task_checklist (FK ON DELETE CASCADE). */
  const deactivate = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('packaging_checklist_items')
        .update({ is_active: false })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ITEMS_KEY }),
  });

  return { save, deactivate };
}
