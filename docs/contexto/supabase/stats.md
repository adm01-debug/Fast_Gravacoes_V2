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
| public.error_logs | ~1.4M | 1.3 GB | 1.2 GB | 173.0 MB | 0 | 5 | ~110 | 2026-12-14 |
| public.cron_health_history | ~60k | 19.0 MB | 10.9 MB | 8.1 MB | ~9.7k | 7 | ~1.2k |  |
| public.rate_limit_logs | ~10.4k | 6.8 MB | 3.6 MB | 3.2 MB | 0 | 5 | ~23.2k | 2026-12-17 |
| public.telemetry_traces | ~6k | 5.3 MB | 2.6 MB | 2.7 MB | ~790 | 6 | ~10 | 2026-12-14 |
| public.edge_health_history | ~3.6k | 3.3 MB | 3.0 MB | 336.0 KB | 0 | 7 | ~90 |  |
| public.audit_log | ~830 | 2.0 MB | 1.2 MB | 744.0 KB | 0 | 5 | ~630 |  |
| public.login_audit | ~3.9k | 1.9 MB | 1.4 MB | 408.0 KB | 0 | ~60 | ~80 | 2026-12-15 |
| public.security_events | ~3.3k | 1.7 MB | 888.0 KB | 800.0 KB | 5 | 7 | ~80 | 2026-12-16 |
| public.push_notifications | ~2.6k | 1.6 MB | 1.2 MB | 400.0 KB | ~160 | ~1.1k | ~32.1k |  |
| public.kpi_alerts | ~7.1k | 1.3 MB | 888.0 KB | 392.0 KB | 0 | ~60 | 2 |  |
| public.system_metrics | ~3.7k | 1.3 MB | 1.1 MB | 168.0 KB | 0 | ~60 | 0 |  |
| public.jobs | ~800 | 736.0 KB | 256.0 KB | 472.0 KB | 0 | ~2.9k | ~137.4k |  |
| public.cron_p95_daily | ~870 | 336.0 KB | 152.0 KB | 144.0 KB | ~30 | 7 | ~520 | 2026-12-16 |
| public.archived_jobs | 0 | 256.0 KB | 8.0 KB | 240.0 KB | 0 | 8 | ~40 |  |
| public.bitrix24_sync_history | ~500 | 240.0 KB | 128.0 KB | 80.0 KB | 0 | 7 | 0 |  |
| public.efficiency_alert_history | 1 | 192.0 KB | 16.0 KB | 136.0 KB | 0 | ~7.9k | ~3.9k |  |
| public.webhook_logs | 0 | 192.0 KB | 0 B | 88.0 KB | 0 | ~20 | 8 |  |
| public.csp_violation_reports | 0 | 144.0 KB | 64.0 KB | 48.0 KB | 0 | 7 | 8 |  |
| public.role_permissions | ~170 | 136.0 KB | 24.0 KB | 80.0 KB | 0 | ~28.1k | 0 |  |
| public.maintenance_records | 0 | 128.0 KB | 8.0 KB | 112.0 KB | 0 | ~480 | 0 |  |
| public.packaging_tasks | 0 | 112.0 KB | 0 B | 88.0 KB | 0 | ~3k | 0 |  |
| public.login_lockouts | ~80 | 104.0 KB | 16.0 KB | 48.0 KB | ~30 | 8 | ~25.2k |  |
| public.blocked_ips | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | 8 | ~10.6k |  |
| public.job_status_audit | 3 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 8 | 0 |  |
| public.password_reset_requests | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | 7 | 1 |  |
| public.query_telemetry | ~60 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~20 | ~150 |  |
| public.machine_health_metrics | 0 | 88.0 KB | 16.0 KB | 48.0 KB | 0 | 8 | ~30 |  |
| public.packaging_defects | 0 | 88.0 KB | 8.0 KB | 72.0 KB | 0 | 8 | 0 |  |
| public.technical_sheets | 0 | 88.0 KB | 0 B | 80.0 KB | 0 | ~8.2k | ~890 |  |
| public.tpm_notification_queue | 0 | 88.0 KB | 8.0 KB | 72.0 KB | 0 | ~2.5k | 0 |  |
| public.user_roles | 1 | 88.0 KB | 8.0 KB | 80.0 KB | 0 | ~33.2M | 0 |  |
| public.daily_summaries | 8 | 80.0 KB | 16.0 KB | 32.0 KB | 0 | 7 | 4 |  |
| public.inventory_items | ~10 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~10k | ~88.3k |  |
| public.inventory_movements | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~8.2k | 0 |  |
| public.machine_downtime | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 8 | 0 |  |
| public.production_lots | 3 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 8 | ~30 |  |
| public.qr_scan_history | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~60 | ~14.6k |  |
| public.shipments | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 8 | 0 |  |
| public.operator_machines | 0 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | ~2.4k | ~8.2k |  |
| public.energy_consumption | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 7 | 0 |  |
| public.erp_api_keys | 1 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 7 | 0 |  |
| public.geo_blocking_logs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 7 | 8 |  |
| public.geo_blocking_rules | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 8 | 0 |  |
| public.geo_blocking_settings | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~6.2k | 0 |  |
| public.job_status_history | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~40 | 0 |  |
| public.machine_event_audit | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 8 | 0 |  |
| public.machines | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~21.3k | ~77.9k |  |
| public.maintenance_schedules | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~250 | 0 |  |
| public.production_losses | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~60 | 0 |  |
| public.push_subscriptions | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 7 | ~20.9k |  |
| public.techniques | 6 | 64.0 KB | 8.0 KB | 16.0 KB | 0 | ~7.8k | 1 |  |
| public.tpm_notification_logs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 7 | 0 |  |
| public.user_devices | 8 | 64.0 KB | 8.0 KB | 48.0 KB | ~20 | ~5.8k | 0 |  |
| public.abc_activity_rates | 4 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | ~60 | 0 |  |
| public.cadastros_espelho | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 7 | ~30 |  |
| public.ip_allowlist | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | ~10.4k | 0 |  |
| public.operator_rankings | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 7 | ~550 |  |
| public.abc_activities | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~60 | 0 |  |
| public.business_config | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~9.8k | 0 |  |
| public.dashboard_layouts | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~520 | 0 |  |
| public.feature_flags | 3 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~6.1k | 0 |  |
| public.lot_components | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 7 | 0 |  |
| public.new_device_alerts | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 7 | 0 |  |
| public.packaging_task_checklist | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 8 | 0 |  |
| public.shipping_providers | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~30 | 0 |  |
| public.tpm_execution_alerts | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 7 | 0 |  |
| public.tpm_executions | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 7 | 0 |  |
| public.user_notification_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 7 | ~240 |  |
| public.autonomous_maintenance_checks | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 7 | 0 |  |
| public.machine_setting_profiles | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public.packaging_sla_overrides | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~1.8k | 0 |  |
| public.shift_occurrences | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 7 | 0 |  |
| public.shift_pending_tasks | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 7 | 0 |  |
| public.spc_measurements | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 7 | 0 |  |
| public.technical_message_feedback | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 4 | 0 |  |
| public.user_mfa_settings | 0 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 7 | ~30 |  |
| app_private.runtime_config | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 5 | ~23.1k |  |
| public.abc_cost_pools | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~60 | 0 |  |
| public.abc_job_costs | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | ~60 | 0 |  |
| public.backup_logs | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~60 | 0 |  |
| public.bitrix24_oauth_states | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 7 | 0 |  |
| public.cadastros_espelho_fontes | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 7 | 0 |  |
| public.energy_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 7 | 0 |  |
| public.first_piece_approvals | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 3 | 0 |  |
| public.gamification_rewards | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~520 | 0 |  |
| public.lot_movements | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 7 | 0 |  |
| public.maintenance_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~16.6k | 0 |  |
| public.maintenance_checklists | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~140 | 0 |  |
| public.maintenance_item_responses | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 7 | 0 |  |
| public.maintenance_types | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~140 | 0 |  |
| public.operator_status_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 7 | ~30 |  |
| public.packaging_checklist_items | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 8 | 0 |  |
| public.packaging_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~1.8k | 0 |  |
| public.pre_production_checklists | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 8 | 0 |  |
| public.prediction_history | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 7 | 0 |  |
| public.profiles | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~11k | ~15.7k |  |
| public.reward_redemptions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~520 | ~990 |  |
| public.spc_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 7 | 0 |  |
| public.technical_sheet_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 8 | 0 |  |
| public.technical_sheet_audit_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 8 | 0 |  |
| public.technical_sheet_materials | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 8 | 0 |  |
| public.technical_sheet_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 8 | 0 |  |
| public.tpm_execution_audit_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 7 | 0 |  |
| public.tpm_notification_templates_published | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~110 | 0 |  |
| public.webhook_deliveries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 8 | 8 |  |
| public.autonomous_checklist_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.bitrix24_field_mappings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.dashboard_presets | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | ~50 |  |
| public.document_versions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.energy_targets | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.lot_quality_inspections | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.machine_predictions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~16.5k | 0 |  |
| public.maintenance_checklist_items | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.maintenance_sensor_readings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 4 |  |
| public.operator_goals | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~1.8k | 0 |  |
| public.operator_skills | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~30 | 0 |  |
| public.production_inks | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.rate_limit_settings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~2k | 0 |  |
| public.report_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.shift_checklist_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.shift_handover_checklist | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.shift_handovers | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.spc_capability_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.spc_control_parameters | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.sync_agendamentos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.technical_conversations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 8 | ~1.8k |  |
| public.technical_documents | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~30 | 0 |  |
| public.technical_messages | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 8 | 0 |  |
| public.technical_sheet_favorites | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 8 | 0 |  |
| public.technical_sheet_steps | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 8 | 0 |  |
| public.technical_sheet_tips | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 8 | 0 |  |
| public.tpm_execution_parts | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.tpm_execution_supplies | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.tpm_parameter_alerts | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~30 | 0 |  |
| public.tpm_severity_configs | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | 0 |  |
| public.user_favorites | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 7 | ~1.8k |  |
| public.bitrix24_oauth_tokens | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 7 | 0 |  |
| public.chat_messages | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 7 | 0 |  |
| public.materials | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~110 | 0 |  |
| public.operator_achievements | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~1k | 0 |  |
| public.product_categories | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~110 | 0 |  |
| public.rls_test_results | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 7 | 0 |  |
| public.technical_sheet_checklist_progress | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 1 | 0 |  |
| public.tpm_notification_templates | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 7 | 0 |  |
| public.webhook_endpoints | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 8 | 0 |  |


## Índices nunca usados (candidatos a remoção; ignore PK/UNIQUE)

| índice | tabela | tamanho |
|---|---|---|
| audit_log_actor_idx | public.audit_log | 448.0 KB |
| idx_cron_health_history_job_time | public.cron_health_history | 3.7 MB |
| idx_error_logs_user_id | public.error_logs | 11.9 MB |
| idx_push_notifications_status_created | public.push_notifications | 72.0 KB |
| idx_security_events_type_user | public.security_events | 80.0 KB |
| idx_security_events_user | public.security_events | 72.0 KB |
| idx_telemetry_traces_service_created | public.telemetry_traces | 928.0 KB |
| idx_telemetry_traces_trace_id | public.telemetry_traces | 792.0 KB |


## Storage

| bucket | objetos (~) | tamanho |
|---|---|---|
| backups | ~40 | 4.8 MB |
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
| authenticated | ~6.5k | ~2.1M | 320.83 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~3.2k | ~1.1M | 350.51 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~1.8k | ~651.6k | 364.03 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~830 | ~395.5k | 478.24 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~25.2k | ~275.7k | 10.94 | `WITH pgrst_source AS ( SELECT "public"."role_permissions"."permission" FROM "public"."role_permissions" WHERE "public"."role_permissions"."role" = $1 LIMIT $2 OFFSET $3 ) SELECT $4::bigint AS total_result_set, pg_catalog` |
| authenticated | ~520 | ~147.7k | 286.89 | `WITH pgrst_source AS ( SELECT "public"."jobs"."id", "public"."jobs"."order_number", "public"."jobs"."client", "public"."jobs"."product", "public"."jobs"."status", "public"."jobs"."updated_at" FROM "public"."jobs" ORDER B` |
| authenticated | ~1.7k | ~147.3k | 85.57 | `WITH pgrst_source AS ( SELECT "public"."jobs".* FROM "public"."jobs" ORDER BY "public"."jobs"."created_at" DESC LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, co` |
| authenticated | ~8.2k | ~134.2k | 16.38 | `WITH pgrst_source AS ( SELECT "public"."inventory_movements".*, row_to_json("inventory_movements_profiles_1".*)::jsonb AS "profiles", row_to_json("inventory_movements_inventory_items_1".*)::jsonb AS "inventory_items" FRO` |
| authenticated | ~8.2k | ~125.7k | 15.38 | `WITH pgrst_source AS ( SELECT "public"."business_config".* FROM "public"."business_config" LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_post` |
| authenticated | ~830 | ~94.5k | 114.46 | `WITH pgrst_source AS ( SELECT "public"."jobs".* FROM "public"."jobs" ORDER BY "public"."jobs"."created_at" DESC LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, co` |
| postgres | ~390 | ~67.9k | 174.56 | `select public.snapshot_cron_health()` |
| authenticated | ~8.2k | ~59.4k | 7.25 | `WITH pgrst_source AS ( SELECT "public"."inventory_items".* FROM "public"."inventory_items" ORDER BY "public"."inventory_items"."name" ASC , "public"."inventory_items"."id" ASC LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS to` |
| authenticated | ~8.2k | ~55.7k | 6.81 | `WITH pgrst_source AS ( SELECT "public"."inventory_items"."id", "public"."inventory_items"."name", "public"."inventory_items"."current_stock", "public"."inventory_items"."min_stock_level" FROM "public"."inventory_items" W` |
| postgres | ~5.8k | ~48.6k | 8.34 | `SELECT public.dispatch_pending_push()` |
| authenticated | ~8.8k | ~45k | 5.08 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM "public"."escalate_job_priorities"() pgrst_call) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_postgrest_t), $4) ` |


## Conexões
| usuário | estado | n |
|---|---|---|
| authenticator | idle | 21 |
| pgbouncer | idle | 2 |
| postgres | active | 1 |
| postgres | idle | 1 |
| supabase_admin | active | 1 |
| supabase_admin | idle | 8 |
| supabase_admin |  | 1 |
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
      "version": "v2.200.0"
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
      "db_connected": true,
      "healthy": true,
      "node": "realtime@2600:1f18:67fc:ac01:98a7:a05:e495:1c52",
      "region": "us-east-1",
      "replication_connected": true
    },
    "name": "realtime",
    "status": "ACTIVE_HEALTHY"
  },
  {
    "healthy": true,
    "info": {
      "db_schema": "public,graphql_public"
    },
    "name": "rest",
    "status": "ACTIVE_HEALTHY"
  },
  {
    "healthy": true,
    "name": "storage",
    "status": "ACTIVE_HEALTHY"
  }
]
```
