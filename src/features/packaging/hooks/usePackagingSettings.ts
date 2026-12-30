import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { resolveEffectiveSlaSettings } from './resolveEffectiveSlaSettings';

export interface PackagingSettings {
  id: string;
  package_types: string[];
  defect_reasons: string[];
  weight_unit: string;
  sla_triage_hours: number;
  sla_packaging_hours: number;
  sla_total_hours: number;
  warning_threshold_pct: number;
}

const DEFAULTS: PackagingSettings = {
  id: '',
  package_types: ['caixa', 'saco', 'envelope', 'pallet'],
  defect_reasons: [],
  weight_unit: 'kg',
  sla_triage_hours: 4,
  sla_packaging_hours: 8,
  sla_total_hours: 24,
  warning_threshold_pct: 75,
};

const QUERY_KEY = ['packaging-settings'] as const;

export function usePackagingSettings() {
  return useQuery<PackagingSettings>({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from('packaging_settings').select('*').limit(1).maybeSingle();
      if (error) throw error;
      return { ...DEFAULTS, ...(data as Partial<PackagingSettings> | null ?? {}) } as PackagingSettings;
    },
    staleTime: 5 * 60_000,
  });
}

export interface PackagingSettingsInput {
  id?: string;
  package_types: string[];
  defect_reasons: string[];
  sla_triage_hours: number;
  sla_packaging_hours: number;
  sla_total_hours: number;
  warning_threshold_pct: number;
}

/**
 * Grava a regra geral de embalagem (policy `Staff manage settings`: coordenador,
 * gerente e admin). A tabela guarda uma linha so; sem `id` o banco ainda nao tem
 * linha nenhuma e o primeiro salvamento insere. `weight_unit` fica de fora de
 * proposito: nenhuma tela consome essa coluna.
 */
export function usePackagingSettingsMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (input: PackagingSettingsInput) => {
      const payload = {
        package_types: input.package_types,
        defect_reasons: input.defect_reasons,
        sla_triage_hours: input.sla_triage_hours,
        sla_packaging_hours: input.sla_packaging_hours,
        sla_total_hours: input.sla_total_hours,
        warning_threshold_pct: input.warning_threshold_pct,
      };
      if (input.id) {
        const { error } = await supabase.from('packaging_settings').update(payload).eq('id', input.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('packaging_settings').insert(payload);
        if (error) throw error;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: QUERY_KEY }),
  });
}

export type SlaLevel = 'ok' | 'warning' | 'overdue';

export interface SlaInfo {
  level: SlaLevel;
  elapsedHours: number;
  slaHours: number;
  progressPct: number;
  label: string;
}

export interface SlaTaskInput {
  status: string;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
  jobs?: { technique_id?: string | null; client?: string | null } | null;
}

export function computeSla(
  task: SlaTaskInput,
  settings: PackagingSettings,
  overrides?: import('./usePackagingSlaOverrides').PackagingSlaOverride[] | null,
): SlaInfo {
  // N22: a regra "cliente+tecnica > cliente > tecnica > global" morava duplicada
  // aqui e em usePackagingSlaOverrides. Passou a ter uma unica implementacao em
  // resolveEffectiveSlaSettings.ts (import tardio do tipo evita ciclo).
  if (overrides && overrides.length > 0 && task.jobs) {
    settings = resolveEffectiveSlaSettings(task.jobs, settings, overrides).settings;
  }

  if (task.status === 'ready_to_ship' || task.status === 'on_hold') {
    return { level: 'ok', elapsedHours: 0, slaHours: 0, progressPct: 0, label: '—' };
  }

  const now = Date.now();
  let sla: number;
  let refIso: string;

  if (task.status === 'pending') {
    sla = settings.sla_triage_hours;
    refIso = task.created_at;
  } else if (task.status === 'in_triage') {
    sla = settings.sla_triage_hours;
    refIso = task.started_at ?? task.created_at;
  } else if (task.status === 'packaging') {
    sla = settings.sla_packaging_hours;
    refIso = task.started_at ?? task.created_at;
  } else {
    sla = settings.sla_total_hours;
    refIso = task.created_at;
  }

  const elapsed = (now - new Date(refIso).getTime()) / (1000 * 60 * 60);
  const pct = sla > 0 ? (elapsed / sla) * 100 : 0;
  const level: SlaLevel =
    pct >= 100 ? 'overdue' : pct >= settings.warning_threshold_pct ? 'warning' : 'ok';

  const label =
    level === 'overdue'
      ? `Atrasado ${(elapsed - sla).toFixed(1)}h`
      : level === 'warning'
      ? `${Math.round(pct)}% do SLA`
      : `${Math.round(pct)}% do SLA`;

  return {
    level,
    elapsedHours: Number(elapsed.toFixed(2)),
    slaHours: sla,
    progressPct: Number(pct.toFixed(1)),
    label,
  };
}
