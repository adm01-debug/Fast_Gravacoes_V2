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
