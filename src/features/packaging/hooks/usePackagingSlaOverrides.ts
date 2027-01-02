import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';

export interface PackagingSlaOverride {
  id: string;
  technique_id: string | null;
  client: string | null;
  sla_triage_hours: number;
  sla_packaging_hours: number;
  sla_total_hours: number;
  warning_threshold_pct: number;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PackagingSlaOverrideInput {
  id?: string;
  technique_id: string | null;
  client: string | null;
  sla_triage_hours: number;
  sla_packaging_hours: number;
  sla_total_hours: number;
  warning_threshold_pct: number;
  notes?: string | null;
  is_active?: boolean;
}

export interface PackagingSlaOverrideHistoryEntry {
  id: string;
  override_id: string;
  operacao: 'criacao' | 'alteracao' | 'desativacao' | 'remocao';
  antes: Partial<PackagingSlaOverride> | null;
  depois: Partial<PackagingSlaOverride> | null;
  alterado_por: string | null;
  alterado_em: string;
}

const HISTORY_KEY = ['packaging-sla-override-history'] as const;

/** E416: quem mudou cada prazo, quando, e qual valor valia antes. */
export function usePackagingSlaOverrideHistory(limit = 100) {
  return useQuery<PackagingSlaOverrideHistoryEntry[]>({
    queryKey: [...HISTORY_KEY, limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('packaging_sla_override_history')
        .select('*')
        .order('alterado_em', { ascending: false })
        .limit(limit);
      if (error) {
        logger.error('usePackagingSlaOverrideHistory failed', error, 'packaging');
        throw error;
      }
      return (data as PackagingSlaOverrideHistoryEntry[] | null) ?? [];
    },
    staleTime: 60_000,
  });
}
const QUERY_KEY = ['packaging-sla-overrides'] as const;

export function usePackagingSlaOverrides() {
  return useQuery<PackagingSlaOverride[]>({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('packaging_sla_overrides')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) {
        logger.error('usePackagingSlaOverrides failed', error, 'packaging');
        throw error;
      }
      return (data as PackagingSlaOverride[] | null) ?? [];
    },
    staleTime: 5 * 60_000,
  });
}

export function usePackagingSlaOverrideMutations() {
  const qc = useQueryClient();

  const save = useMutation({
    mutationFn: async (input: PackagingSlaOverrideInput) => {
      const payload = {
        technique_id: input.technique_id,
        client: input.client?.trim() || null,
        sla_triage_hours: input.sla_triage_hours,
        sla_packaging_hours: input.sla_packaging_hours,
        sla_total_hours: input.sla_total_hours,
        warning_threshold_pct: input.warning_threshold_pct,
        notes: input.notes ?? null,
        is_active: input.is_active ?? true,
      };
      if (input.id) {
        const { error } = await supabase.from('packaging_sla_overrides').update(payload).eq('id', input.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('packaging_sla_overrides').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      void qc.invalidateQueries({ queryKey: HISTORY_KEY });
    },
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('packaging_sla_overrides').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      void qc.invalidateQueries({ queryKey: HISTORY_KEY });
    },
  });

  return { save, remove };
}

// N22: a implementacao passou para resolveEffectiveSlaSettings.ts, para que
// computeSla (usePackagingSettings) pudesse reusar sem import circular.
// Reexportado aqui para nao quebrar quem ja importava deste modulo.
export { resolveEffectiveSlaSettings } from './resolveEffectiveSlaSettings';
export type { ResolvedSla, SlaScope } from './resolveEffectiveSlaSettings';
