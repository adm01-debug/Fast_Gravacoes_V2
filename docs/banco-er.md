# Banco: diagrama ER

Gerado em 2026-12-25 do snapshot de produção (`origin/contexto`, `docs/contexto/supabase/snapshot.json`,
coletado em 2026-12-24). É uma foto: para o estado de hoje e para colunas, leia
`docs/contexto/supabase/tables/public/<tabela>.md`.

Mostra as 121 chaves estrangeiras entre tabelas do schema `public`. Ficam de fora as FKs para
`auth.users` e as 51 (de 144) tabelas sem FK de ou para outra tabela de `public`. `|o` = coluna aceita
nulo; `||` = obrigatória.

## Ordens de serviço e produção

```mermaid
erDiagram
  jobs ||--o{ first_piece_approvals : "job_id"
  jobs ||--o{ job_status_audit : "job_id"
  profiles |o--o{ job_status_history : "changed_by"
  jobs ||--o{ job_status_history : "job_id"
  machines |o--o{ jobs : "machine_id"
  jobs |o--o{ jobs : "parent_job_id"
  product_categories |o--o{ jobs : "product_category_id"
  shipments |o--o{ jobs : "shipment_id"
  technical_sheets |o--o{ jobs : "technical_sheet_id"
  techniques ||--o{ jobs : "technique_id"
  jobs |o--o{ machine_downtime : "job_id"
  machines ||--o{ machine_downtime : "machine_id"
  machines |o--o{ machine_setting_profiles : "machine_id"
  techniques ||--o{ machine_setting_profiles : "technique_id"
  techniques ||--o{ machines : "technique_id"
  machines ||--o{ operator_machines : "machine_id"
  jobs ||--o{ pre_production_checklists : "job_id"
  jobs ||--o{ production_losses : "job_id"
  jobs ||--o{ qr_scan_history : "job_id"
```

## Lotes, embalagem, expedição e estoque

```mermaid
erDiagram
  inventory_items ||--o{ inventory_movements : "item_id"
  jobs |o--o{ inventory_movements : "job_id"
  profiles |o--o{ inventory_movements : "user_id"
  production_lots |o--o{ lot_components : "component_lot_id"
  production_lots ||--o{ lot_components : "lot_id"
  materials |o--o{ lot_components : "material_id"
  jobs |o--o{ lot_movements : "job_id"
  production_lots ||--o{ lot_movements : "lot_id"
  production_lots ||--o{ lot_quality_inspections : "lot_id"
  packaging_tasks ||--o{ packaging_defects : "packaging_task_id"
  techniques |o--o{ packaging_sla_overrides : "technique_id"
  packaging_checklist_items ||--o{ packaging_task_checklist : "item_id"
  packaging_tasks ||--o{ packaging_task_checklist : "packaging_task_id"
  jobs ||--o{ packaging_tasks : "job_id"
  jobs |o--o{ production_lots : "job_id"
  jobs |o--o{ shipments : "job_id"
  shipping_providers |o--o{ shipments : "provider_id"
```

## Manutenção e TPM

```mermaid
erDiagram
  machines ||--o{ autonomous_checklist_templates : "machine_id"
  machines ||--o{ autonomous_maintenance_checks : "machine_id"
  autonomous_checklist_templates |o--o{ autonomous_maintenance_checks : "template_id"
  machines ||--o{ maintenance_alerts : "machine_id"
  maintenance_schedules ||--o{ maintenance_alerts : "schedule_id"
  maintenance_checklists ||--o{ maintenance_checklist_items : "checklist_id"
  maintenance_types ||--o{ maintenance_checklists : "maintenance_type_id"
  techniques |o--o{ maintenance_checklists : "technique_id"
  maintenance_checklist_items ||--o{ maintenance_item_responses : "checklist_item_id"
  maintenance_records ||--o{ maintenance_item_responses : "record_id"
  machines ||--o{ maintenance_records : "machine_id"
  maintenance_types ||--o{ maintenance_records : "maintenance_type_id"
  maintenance_schedules ||--o{ maintenance_records : "schedule_id"
  technical_sheets |o--o{ maintenance_records : "technical_sheet_id"
  machines ||--o{ maintenance_schedules : "machine_id"
  maintenance_types ||--o{ maintenance_schedules : "maintenance_type_id"
  machines ||--o{ maintenance_sensor_readings : "machine_id"
  maintenance_records ||--o{ tpm_execution_alerts : "execution_id"
  maintenance_records ||--o{ tpm_execution_audit_logs : "execution_id"
  maintenance_records |o--o{ tpm_execution_parts : "execution_id"
  maintenance_records ||--o{ tpm_execution_supplies : "execution_id"
  machines |o--o{ tpm_executions : "machine_id"
  maintenance_schedules |o--o{ tpm_executions : "schedule_id"
  technical_sheets |o--o{ tpm_executions : "technical_sheet_id"
  machines |o--o{ tpm_notification_logs : "machine_id"
  machines |o--o{ tpm_notification_queue : "machine_id"
  tpm_notification_templates_published |o--o{ tpm_notification_queue : "template_id"
  tpm_notification_templates |o--o{ tpm_notification_templates_published : "template_id"
  maintenance_records |o--o{ tpm_parameter_alerts : "execution_id"
  machines |o--o{ tpm_severity_configs : "machine_id"
```

## Fichas e documentos técnicos

```mermaid
erDiagram
  technical_documents ||--o{ document_versions : "document_id"
  technical_sheets |o--o{ technical_documents : "technical_sheet_id"
  technical_sheets |o--o{ technical_sheet_audit : "technical_sheet_id"
  technical_sheets |o--o{ technical_sheet_audit_logs : "technical_sheet_id"
  technical_sheets ||--o{ technical_sheet_checklist_progress : "technical_sheet_id"
  technical_sheets |o--o{ technical_sheet_favorites : "technical_sheet_id"
  inventory_items |o--o{ technical_sheet_materials : "inventory_item_id"
  technical_sheets ||--o{ technical_sheet_materials : "technical_sheet_id"
  technical_sheets ||--o{ technical_sheet_steps : "technical_sheet_id"
  technical_sheets ||--o{ technical_sheet_tips : "technical_sheet_id"
  technical_sheets ||--o{ technical_sheet_versions : "sheet_id"
  production_inks |o--o{ technical_sheets : "ink_id"
  machine_setting_profiles |o--o{ technical_sheets : "machine_setting_profile_id"
  materials |o--o{ technical_sheets : "material_id"
  product_categories |o--o{ technical_sheets : "product_category_id"
  machines |o--o{ technical_sheets : "recommended_machine_id"
  techniques ||--o{ technical_sheets : "technique_id"
```

## Turnos

```mermaid
erDiagram
  machines |o--o{ shift_checklist_templates : "machine_id"
  shift_handovers ||--o{ shift_handover_checklist : "handover_id"
  machines |o--o{ shift_handovers : "machine_id"
  shift_handovers ||--o{ shift_occurrences : "handover_id"
  jobs |o--o{ shift_occurrences : "job_id"
  machines |o--o{ shift_occurrences : "machine_id"
  shift_handovers ||--o{ shift_pending_tasks : "handover_id"
  jobs |o--o{ shift_pending_tasks : "job_id"
  machines |o--o{ shift_pending_tasks : "machine_id"
```

## Custos ABC, SPC e monitoramento de máquina

```mermaid
erDiagram
  techniques |o--o{ abc_activities : "technique_id"
  abc_activities ||--o{ abc_activity_rates : "activity_id"
  abc_cost_pools ||--o{ abc_activity_rates : "cost_pool_id"
  abc_activities ||--o{ abc_job_costs : "activity_id"
  abc_cost_pools ||--o{ abc_job_costs : "cost_pool_id"
  jobs ||--o{ abc_job_costs : "job_id"
  machines |o--o{ efficiency_alert_history : "machine_id"
  machines |o--o{ energy_alerts : "machine_id"
  machines |o--o{ energy_consumption : "machine_id"
  machines |o--o{ energy_targets : "machine_id"
  machines |o--o{ kpi_alerts : "machine_id"
  machines ||--o{ machine_event_audit : "machine_id"
  machines ||--o{ machine_health_metrics : "machine_id"
  machines ||--o{ machine_predictions : "machine_id"
  machines ||--o{ prediction_history : "machine_id"
  machine_predictions ||--o{ prediction_history : "prediction_id"
  spc_measurements |o--o{ spc_alerts : "measurement_id"
  spc_control_parameters ||--o{ spc_alerts : "parameter_id"
  spc_control_parameters ||--o{ spc_capability_history : "parameter_id"
  machines |o--o{ spc_control_parameters : "machine_id"
  jobs |o--o{ spc_measurements : "job_id"
  production_lots |o--o{ spc_measurements : "lot_id"
  spc_control_parameters ||--o{ spc_measurements : "parameter_id"
```

## Demais

```mermaid
erDiagram
  user_devices |o--o{ new_device_alerts : "device_id"
  gamification_rewards ||--o{ reward_redemptions : "reward_id"
  technical_messages ||--o{ technical_message_feedback : "message_id"
  technical_conversations ||--o{ technical_messages : "conversation_id"
  profiles ||--o{ user_roles : "user_id"
  webhook_endpoints ||--o{ webhook_deliveries : "endpoint_id"
```
