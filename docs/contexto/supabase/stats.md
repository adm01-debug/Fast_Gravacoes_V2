# Métricas (voláteis — mudam sem alteração de schema)

Valores aproximados de propósito, para não gerar commits a cada coleta. Fora de `snapshot.json`; o bruto está em `stats.json`.

## Banco

| métrica | valor |
|---|---|
| tamanho | 1.4 GB |
| schema public | 1.4 GB |
| schema app_private | 32.0 KB |


## Tabelas (ordenadas por tamanho)

| tabela | linhas (~) | total | heap | índices | linhas mortas (~) | seq scans (~) | idx scans (~) | último autovacuum |
|---|---|---|---|---|---|---|---|---|
| public.error_logs | ~1.8M | 1.3 GB | 1.2 GB | 172.9 MB | 0 | 0 | 0 |  |
| public.cron_health_history | ~52.7k | 15.5 MB | 8.7 MB | 6.7 MB | 0 | 0 | 0 |  |
| public.rate_limit_logs | ~15.2k | 7.8 MB | 4.6 MB | 3.2 MB | 0 | 0 | 0 |  |
| public.telemetry_traces | ~5.6k | 5.1 MB | 2.6 MB | 2.5 MB | 0 | 0 | 0 |  |
| public.edge_health_history | ~2.5k | 2.3 MB | 2.0 MB | 240.0 KB | 0 | 0 | 0 |  |
| public.audit_log | ~830 | 2.0 MB | 1.2 MB | 728.0 KB | 0 | 0 | 0 |  |
| public.kpi_alerts | ~7.1k | 1.3 MB | 888.0 KB | 392.0 KB | 0 | 0 | 0 |  |
| public.push_notifications | ~2.1k | 1.3 MB | 968.0 KB | 312.0 KB | 0 | 0 | 0 |  |
| public.system_metrics | ~2.6k | 944.0 KB | 768.0 KB | 136.0 KB | 0 | 0 | 0 |  |
| public.jobs | ~650 | 680.0 KB | 152.0 KB | 488.0 KB | 0 | 0 | 0 |  |
| public.cron_p95_daily | ~640 | 280.0 KB | 120.0 KB | 120.0 KB | 0 | 0 | 0 |  |
| public.archived_jobs | 0 | 256.0 KB | 8.0 KB | 240.0 KB | 0 | 0 | 0 |  |
| public.bitrix24_sync_history | ~500 | 240.0 KB | 128.0 KB | 80.0 KB | 0 | 0 | 0 |  |
| public.security_events | ~50 | 216.0 KB | 88.0 KB | 96.0 KB | 0 | 0 | 0 |  |
| public.efficiency_alert_history | 1 | 192.0 KB | 16.0 KB | 136.0 KB | 0 | 0 | 0 |  |
| public.webhook_logs | 0 | 192.0 KB | 0 B | 88.0 KB | 0 | 0 | 0 |  |
| public.csp_violation_reports | 0 | 136.0 KB | 56.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.role_permissions | ~170 | 136.0 KB | 24.0 KB | 80.0 KB | 0 | 0 | 0 |  |
| public.maintenance_records | 0 | 128.0 KB | 8.0 KB | 112.0 KB | 0 | 0 | 0 |  |
| public.packaging_tasks | 0 | 112.0 KB | 0 B | 88.0 KB | 0 | 0 | 0 |  |
| public.login_lockouts | ~80 | 104.0 KB | 16.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.blocked_ips | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | 0 | 0 |  |
| public.job_status_audit | 3 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.password_reset_requests | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | 0 | 0 |  |
| public.packaging_defects | 0 | 88.0 KB | 8.0 KB | 72.0 KB | 0 | 0 | 0 |  |
| public.tpm_notification_queue | 0 | 88.0 KB | 8.0 KB | 72.0 KB | 0 | 0 | 0 |  |
| public.user_roles | 1 | 88.0 KB | 8.0 KB | 80.0 KB | 0 | 0 | 0 |  |
| public.inventory_items | ~10 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.inventory_movements | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.machine_downtime | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.production_lots | 3 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.qr_scan_history | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.shipments | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.operator_machines | 0 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | 0 | 0 |  |
| public.energy_consumption | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.erp_api_keys | 1 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.geo_blocking_logs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.geo_blocking_rules | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.geo_blocking_settings | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.job_status_history | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.machine_event_audit | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.machines | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.maintenance_schedules | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.production_losses | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.push_subscriptions | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.technical_sheets | 0 | 64.0 KB | 0 B | 56.0 KB | 0 | 0 | 0 |  |
| public.techniques | 6 | 64.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.tpm_notification_logs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.user_devices | 5 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.abc_activity_rates | 4 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.cadastros_espelho | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 0 | 0 |  |
| public.ip_allowlist | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 0 | 0 |  |
| public.machine_health_metrics | 0 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 0 | 0 |  |
| public.operator_rankings | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 0 | 0 |  |
| public.abc_activities | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.business_config | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.daily_summaries | 8 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.dashboard_layouts | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.feature_flags | 3 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.lot_components | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public.new_device_alerts | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.packaging_task_checklist | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public.shipping_providers | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.tpm_execution_alerts | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.tpm_executions | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 0 | 0 |  |
| public.user_notification_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| public.autonomous_maintenance_checks | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.packaging_sla_overrides | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.shift_occurrences | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.shift_pending_tasks | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.spc_measurements | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.user_mfa_settings | 0 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 0 | 0 |  |
| app_private.runtime_config | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.abc_cost_pools | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.abc_job_costs | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | 0 | 0 |  |
| public.backup_logs | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.bitrix24_oauth_states | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.cadastros_espelho_fontes | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.energy_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.gamification_rewards | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.login_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.lot_movements | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.maintenance_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.maintenance_checklists | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.maintenance_item_responses | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.maintenance_types | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.operator_status_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.packaging_checklist_items | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.packaging_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.pre_production_checklists | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.prediction_history | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.profiles | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 0 | 0 |  |
| public.query_telemetry | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.reward_redemptions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.spc_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.technical_sheet_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.technical_sheet_audit_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.technical_sheet_materials | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.technical_sheet_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.tpm_execution_audit_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.tpm_notification_templates_published | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.webhook_deliveries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.autonomous_checklist_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.bitrix24_field_mappings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.dashboard_presets | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.document_versions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.energy_targets | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.lot_quality_inspections | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.machine_predictions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.maintenance_checklist_items | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.maintenance_sensor_readings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.operator_goals | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.operator_skills | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.rate_limit_settings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.report_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.shift_checklist_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.shift_handover_checklist | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.shift_handovers | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.spc_capability_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.spc_control_parameters | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.sync_agendamentos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.technical_conversations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.technical_documents | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.technical_messages | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.technical_sheet_favorites | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 0 | 0 |  |
| public.technical_sheet_steps | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.technical_sheet_tips | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.tpm_execution_parts | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.tpm_execution_supplies | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.tpm_parameter_alerts | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.tpm_severity_configs | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.user_favorites | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 0 | 0 |  |
| public.bitrix24_oauth_tokens | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.chat_messages | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.materials | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.operator_achievements | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.product_categories | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.rls_test_results | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.tpm_notification_templates | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |
| public.webhook_endpoints | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 0 | 0 |  |


## Índices nunca usados (candidatos a remoção; ignore PK/UNIQUE)

| índice | tabela | tamanho |
|---|---|---|
| audit_log_actor_idx | public.audit_log | 448.0 KB |
| audit_log_entity_idx | public.audit_log | 128.0 KB |
| idx_cron_health_history_captured_at | public.cron_health_history | 1.1 MB |
| idx_cron_health_history_job_time | public.cron_health_history | 3.2 MB |
| idx_edge_health_history_captured_at | public.edge_health_history | 120.0 KB |
| idx_error_logs_created_at_desc | public.error_logs | 38.6 MB |
| idx_error_logs_user_id | public.error_logs | 11.8 MB |
| idx_jobs_status_technique_priority | public.jobs | 80.0 KB |
| idx_kpi_alerts_machine_id | public.kpi_alerts | 80.0 KB |
| idx_push_notifications_user_created | public.push_notifications | 112.0 KB |
| idx_rate_limit_logs_created | public.rate_limit_logs | 1.3 MB |
| idx_rate_limit_logs_ip | public.rate_limit_logs | 304.0 KB |
| idx_rate_limit_logs_user_id | public.rate_limit_logs | 352.0 KB |
| idx_telemetry_traces_created_at | public.telemetry_traces | 448.0 KB |
| idx_telemetry_traces_service_created | public.telemetry_traces | 792.0 KB |
| idx_telemetry_traces_trace_id | public.telemetry_traces | 792.0 KB |


## Storage

| bucket | objetos (~) | tamanho |
|---|---|---|
| backups | ~20 | 2.2 MB |
| production-photos | 3 | 196 B |


## Auth (agregados)

| métrica | valor |
|---|---|
| usuários (~) | ~10 |
| confirmados (~) | ~10 |
| criados últimos 30d (~) | 1 |

| provider | usuários (~) |
|---|---|
| email | 5 |
| google | 3 |


## Consultas mais custosas (pg_stat_statements, desde o último reset)
| role | chamadas (~) | total ms (~) | média ms | query |
|---|---|---|---|---|
| authenticator | 1 | ~850 | 852.74 | `SELECT name FROM pg_timezone_names` |
| postgres | 1 | ~290 | 288.08 | `SELECT e.extname AS name, e.extversion AS version, n.nspname AS schema, (SELECT default_version FROM pg_available_extensions a WHERE a.name = e.extname) AS available_version FROM pg_extension e JOIN pg_namespace n ON n.o` |
| authenticator | 1 | ~170 | 166.62 | `WITH -- Recursively get the base types of domains base_types AS ( WITH RECURSIVE recurse AS ( SELECT oid, typbasetype, typnamespace AS base_namespace, COALESCE(NULLIF(typbasetype, $2), oid) AS base_type FROM pg_type UNIO` |
| postgres | 1 | ~160 | 163.39 | `SELECT jobid, runid, status, start_time, end_time, EXTRACT($2 FROM (end_time - start_time))::numeric(10,2) AS seconds, left(return_message, $3) AS return_message FROM (SELECT *, row_number() OVER (PARTITION BY jobid ORDE` |
| postgres | 1 | ~80 | 77.96 | `SELECT n.nspname AS schema, c.relname AS name, GREATEST(c.reltuples::bigint, $1) AS est_rows, pg_total_relation_size(c.oid) AS total_bytes, pg_relation_size(c.oid) AS heap_bytes, pg_indexes_size(c.oid) AS index_bytes, s.` |
| authenticator | 1 | ~60 | 62.79 | `WITH -- Recursively get the base types of domains base_types AS ( WITH RECURSIVE recurse AS ( SELECT oid, typbasetype, typnamespace AS base_namespace, COALESCE(NULLIF(typbasetype, $3), oid) AS base_type FROM pg_type UNIO` |
| postgres | 1 | ~50 | 54.37 | `SELECT n.nspname AS schema, c.relname AS "table", a.attnum AS position, a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type, NOT a.attnotnull AS nullable, pg_get_expr(d.adbin, d.adrelid) AS "default", NULLIF(` |
| postgres | 1 | ~30 | 32.40 | `SELECT n.nspname AS schema, t.relname AS "table", ic.relname AS name, pg_get_indexdef(ix.indexrelid) AS definition, ix.indisunique AS is_unique, ix.indisprimary AS is_primary, ix.indisvalid AS is_valid, am.amname AS meth` |
| postgres | 1 | ~30 | 25.66 | `SELECT n.nspname AS schema, c.relname AS "table", con.conname AS name, CASE con.contype WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 THEN $6 WHEN $7 THEN $8 WHEN $9 THEN $10 ELSE con.contype::text END AS type, pg_get_constrai` |
| postgres | 1 | ~20 | 25.28 | `SELECT table_schema AS schema, table_name AS "table", grantee, string_agg(privilege_type, $1 ORDER BY privilege_type) AS privileges FROM information_schema.role_table_grants WHERE grantee NOT IN ($2, $3, $4, $5, $6, $7, ` |
| postgres | 1 | ~20 | 21.55 | `SELECT schemaname AS schema, tablename AS "table", policyname AS name, permissive, roles, cmd, qual AS "using", with_check FROM pg_policies WHERE schemaname NOT IN ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,` |
| postgres | 1 | ~20 | 18.43 | `SELECT n.nspname AS schema, p.proname AS name, pg_get_function_identity_arguments(p.oid) AS args, pg_get_function_result(p.oid) AS returns, l.lanname AS language, CASE p.prokind WHEN $1 THEN $2 WHEN $3 THEN $4 WHEN $5 TH` |
| postgres | 1 | ~20 | 17.48 | `SELECT version, name, statements FROM supabase_migrations.schema_migrations ORDER BY version` |
| postgres | 1 | ~20 | 14.99 | `SELECT schemaname AS schema, tablename AS "table", policyname AS name, coalesce(qual, $1) \|\| $2 \|\| coalesce(with_check, $3) AS expr FROM pg_policies WHERE schemaname NOT IN ($4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $1` |
| pgbouncer | 2 | ~10 | 6.62 | `SELECT t.oid, t.typname, t.typsend, t.typreceive, t.typoutput, t.typinput, coalesce(d.typelem, t.typelem), coalesce(r.rngsubtype, $1), ARRAY ( SELECT a.atttypid FROM pg_attribute AS a WHERE a.attrelid = t.typrelid AND a.` |


## Conexões
| usuário | estado | n |
|---|---|---|
| authenticator | idle | 1 |
| pgbouncer | idle | 2 |
| postgres | active | 1 |
| supabase_admin | idle | 1 |
| supabase_auth_admin | idle | 1 |
| supabase_storage_admin | idle | 1 |


## Saúde dos serviços
```json
[
  {
    "healthy": true,
    "info": {
      "description": "GoTrue is a user registration and authentication API",
      "name": "GoTrue",
      "version": "v2.199.0"
    },
    "name": "auth",
    "status": "ACTIVE_HEALTHY"
  },
  {
    "healthy": true,
    "name": "db",
    "status": "ACTIVE_HEALTHY"
  },
  {
    "healthy": true,
    "name": "pooler",
    "status": "ACTIVE_HEALTHY"
  },
  {
    "healthy": true,
    "info": {
      "connected_cluster": 0,
      "db_connected": false,
      "healthy": true,
      "node": "realtime@2600:1f1c:c90:ad00:3393:f6a4:9350:1d63",
      "region": "us-west-1",
      "replication_connected": false
    },
    "name": "realtime",
    "status": "ACTIVE_HEALTHY"
  },
  {
    "error": "Service health check failed",
    "healthy": false,
    "info": {
      "db_schema": "public,graphql_public"
    },
    "name": "rest",
    "status": "UNHEALTHY"
  },
  {
    "healthy": true,
    "name": "storage",
    "status": "ACTIVE_HEALTHY"
  }
]
```
