// Entidades que public.audit_log realmente recebe, conferidas em
// origin/contexto:docs/contexto/supabase/triggers.md e nas tres unicas funcoes
// que inserem na tabela:
//  - audit_trigger_func grava TG_TABLE_NAME (jobs, lot_components,
//    lot_quality_inspections, packaging_defects, packaging_tasks,
//    packaging_task_checklist);
//  - audit_logistics_changes grava TG_TABLE_NAME (shipments, shipping_providers);
//  - log_role_changes grava 'user_role'.
// Maquina (machine_event_audit), ficha tecnica (technical_sheet_audit) e
// execucao TPM (tpm_execution_audit_logs) tem trilha propria e NUNCA chegam ao
// audit_log: pedir 'machines'/'technical_sheets'/'maintenance' aqui devolve zero
// sempre.
export const AUDIT_LOG_ENTITY_TYPES = [
  'jobs',
  'lot_components',
  'lot_quality_inspections',
  'packaging_tasks',
  'packaging_task_checklist',
  'packaging_defects',
  'shipments',
  'shipping_providers',
  'user_role',
] as const;

const AUDIT_ENTITY_LABELS: Record<string, string> = {
  jobs: 'Ordens de serviço',
  lot_components: 'Componentes de lote',
  lot_quality_inspections: 'Inspeções de qualidade',
  packaging_tasks: 'Tarefas de embalagem',
  packaging_task_checklist: 'Checklist de embalagem',
  packaging_defects: 'Defeitos de embalagem',
  shipments: 'Envios',
  shipping_providers: 'Transportadoras',
  user_role: 'Papéis de usuário',
  machine_event_audit: 'Máquinas',
  technical_sheet_audit: 'Fichas técnicas',
};

export function auditEntityLabel(entityType: string): string {
  return AUDIT_ENTITY_LABELS[entityType] ?? entityType;
}
