import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface PreProductionChecklistRecord {
  id: string;
  job_id: string;
  checked_by_name: string | null;
  material_verified: boolean;
  color_verified: boolean;
  machine_clean: boolean;
  tools_ready: boolean;
  notes: string | null;
  completed_at: string | null;
  created_at: string;
}

/**
 * Lê o checklist de pré-produção preenchido pelo operador para a OS.
 * Retorna apenas o registro mais recente; `completed_at` nulo = checklist salvo parcial.
 */
export function usePreProductionChecklist(jobId: string | null | undefined) {
  return useQuery({
    queryKey: ['pre-production-checklist', jobId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pre_production_checklists')
        .select(
          'id, job_id, checked_by_name, material_verified, color_verified, machine_clean, tools_ready, notes, completed_at, created_at'
        )
        .eq('job_id', jobId as string)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      return (data as PreProductionChecklistRecord | null) ?? null;
    },
    enabled: !!jobId,
  });
}
