/**
 * Regras da consulta do `excel-export`. A leitura usa service_role, então é
 * aqui que se decide o que sai: coluna nova no banco só entra na exportação
 * quando for incluída nesta lista.
 */
export const COLUNAS_PERMITIDAS: Record<string, readonly string[]> = {
  jobs: ['id', 'order_number', 'client', 'product', 'quantity', 'technique_id', 'machine_id', 'scheduled_date', 'start_time', 'end_time', 'estimated_duration', 'status', 'gravure_color', 'notes', 'actual_start_time', 'actual_end_time', 'lost_pieces', 'priority', 'created_at', 'updated_at', 'production_photos', 'produced_quantity', 'product_category_id', 'delay_reason', 'rework_reason', 'loss_category', 'sort_order', 'operator_id', 'shipment_id', 'shipping_status', 'parent_job_id', 'cancel_reason', 'external_ref', 'technical_sheet_id', 'priority_rank', 'dispatch_deadline'],
  machines: ['id', 'code', 'name', 'technique_id', 'is_active', 'created_at'],
  techniques: ['id', 'name', 'short_name', 'color', 'setup_time', 'created_at', 'low_threshold', 'medium_threshold', 'high_threshold'],
  maintenance_schedules: ['id', 'machine_id', 'maintenance_type_id', 'name', 'description', 'interval_days', 'last_completed_at', 'next_due_at', 'estimated_duration_minutes', 'is_active', 'created_by', 'created_at', 'updated_at'],
  maintenance_records: ['id', 'schedule_id', 'machine_id', 'maintenance_type_id', 'performed_by', 'performed_by_name', 'started_at', 'completed_at', 'status', 'notes', 'photos', 'total_cost', 'downtime_minutes', 'created_at', 'approver_id', 'approved_at', 'signature_url', 'next_scheduled_date_after_approval', 'correction_notes', 'correction_deadline', 'checklist_snapshot', 'technical_sheet_id', 'adjustment_parameters', 'checklist_version', 'technical_sheet_version', 'quality_responses', 'justification', 'override_justification', 'override_by'],
  production_lots: ['id', 'lot_number', 'job_id', 'product_name', 'quantity', 'produced_quantity', 'status', 'production_date', 'expiration_date', 'notes', 'created_at', 'updated_at', 'deleted_at', 'deleted_by', 'updated_by'],
  energy_consumption: ['id', 'machine_id', 'recorded_at', 'consumption_kwh', 'power_factor', 'voltage', 'current_amps', 'peak_demand_kw', 'cost_per_kwh', 'total_cost', 'reading_type', 'notes', 'created_at'],
  spc_measurements: ['id', 'parameter_id', 'job_id', 'lot_id', 'sample_number', 'values', 'mean_value', 'range_value', 'std_deviation', 'is_in_control', 'out_of_control_type', 'operator_id', 'operator_name', 'notes', 'measured_at', 'created_at'],
  operator_rankings: ['id', 'operator_id', 'ranking_type', 'period_start', 'period_end', 'position', 'total_points', 'total_produced', 'efficiency_rate', 'quality_rate', 'calculated_at'],
  shift_handovers: ['id', 'shift_date', 'shift_type', 'outgoing_operator_id', 'incoming_operator_id', 'machine_id', 'status', 'general_notes', 'started_at', 'completed_at', 'accepted_at', 'created_at', 'updated_at', 'context_links'],
};

/** Ordem do arquivo (mais recentes primeiro): é o que fica se houver corte. */
export const colunaDeOrdem = (tabela: string): string =>
  tabela === 'operator_rankings' ? 'calculated_at' : 'created_at';

export function colunasValidas(tabela: string, colunas: unknown): colunas is string[] {
  return Array.isArray(colunas) &&
    colunas.every((c) => typeof c === 'string' && COLUNAS_PERMITIDAS[tabela].includes(c));
}

const escalar = (v: unknown): boolean =>
  typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v);

/** `null` quando algum filtro cita coluna fora da lista ou traz valor que não é texto, número ou booleano. */
export function lerFiltros(tabela: string, filtros: unknown): [string, unknown][] | null {
  if (!filtros) return [];
  if (typeof filtros !== 'object' || Array.isArray(filtros)) return null;
  const entradas = Object.entries(filtros);
  const validas = entradas.every(([coluna, valor]) =>
    COLUNAS_PERMITIDAS[tabela].includes(coluna) &&
    (Array.isArray(valor) ? valor.every(escalar) : escalar(valor))
  );
  return validas ? entradas : null;
}

/** max_rows do PostgREST: um `.limit()` maior volta cortado em 1000, sem erro. */
export const TAMANHO_DA_PAGINA = 1000;
export const TETO_DE_LINHAS = 20000;

/**
 * Lê página a página até acabar ou passar do teto. Deduplica por `id` porque um
 * INSERT durante a leitura empurra linhas para a página seguinte.
 */
export async function lerEmPaginas(
  buscar: (de: number, ate: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<{ linhas: Record<string, unknown>[]; cortado: boolean }> {
  const porId = new Map<unknown, Record<string, unknown>>();
  for (let de = 0; porId.size <= TETO_DE_LINHAS; de += TAMANHO_DA_PAGINA) {
    const { data, error } = await buscar(de, de + TAMANHO_DA_PAGINA - 1);
    if (error) throw error;
    const pagina = (data ?? []) as Record<string, unknown>[];
    for (const linha of pagina) porId.set(linha.id, linha);
    if (pagina.length < TAMANHO_DA_PAGINA) break;
  }
  const linhas = [...porId.values()];
  return { linhas: linhas.slice(0, TETO_DE_LINHAS), cortado: linhas.length > TETO_DE_LINHAS };
}
