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
| public.error_logs | ~1M | 1.3 GB | 1.2 GB | 173.0 MB | ~51.9k | ~10 | ~130 | 2026-12-22 |
| public.cron_health_history | ~68.8k | 21.3 MB | 12.2 MB | 9.1 MB | ~2.2k | ~10 | ~2.5k | 2026-12-18 |
| public.rate_limit_logs | ~4.1k | 6.8 MB | 3.6 MB | 3.2 MB | ~220 | ~10 | ~27.4k | 2026-12-22 |
| public.telemetry_traces | ~5.2k | 5.3 MB | 2.6 MB | 2.7 MB | ~1.1k | ~10 | ~30 | 2026-12-14 |
| public.edge_health_history | ~5k | 4.5 MB | 4.0 MB | 464.0 KB | 0 | ~10 | ~110 | 2026-12-20 |
| public.push_notifications | ~3.3k | 2.1 MB | 1.6 MB | 496.0 KB | ~160 | ~3.8k | ~42.7k |  |
| public.audit_log | ~830 | 2.0 MB | 1.2 MB | 744.0 KB | 0 | ~10 | ~660 |  |
| public.login_audit | ~4.6k | 1.9 MB | 1.4 MB | 440.0 KB | 0 | ~60 | ~100 | 2026-12-22 |
| public.security_events | ~3.7k | 1.8 MB | 888.0 KB | 880.0 KB | 5 | ~10 | ~110 | 2026-12-16 |
| public.system_metrics | ~5.1k | 1.8 MB | 1.5 MB | 248.0 KB | 0 | ~60 | 0 | 2026-12-20 |
| public.kpi_alerts | ~7.1k | 1.3 MB | 888.0 KB | 392.0 KB | 0 | ~60 | 2 |  |
| public.jobs | ~800 | 736.0 KB | 256.0 KB | 472.0 KB | 0 | ~5.8k | ~257.2k |  |
| public.cron_p95_daily | ~1000 | 360.0 KB | 160.0 KB | 160.0 KB | ~40 | ~10 | ~1.2k | 2026-12-21 |
| public.archived_jobs | 0 | 256.0 KB | 8.0 KB | 240.0 KB | 0 | ~10 | ~50 |  |
| public.bitrix24_sync_history | ~500 | 240.0 KB | 128.0 KB | 80.0 KB | 0 | ~10 | 0 |  |
| public.efficiency_alert_history | 1 | 192.0 KB | 16.0 KB | 136.0 KB | 0 | ~8.8k | ~4.4k |  |
| public.webhook_logs | 0 | 192.0 KB | 0 B | 88.0 KB | 0 | ~30 | ~20 |  |
| public.csp_violation_reports | 0 | 160.0 KB | 80.0 KB | 48.0 KB | 0 | ~10 | ~20 |  |
| public.role_permissions | ~170 | 136.0 KB | 24.0 KB | 80.0 KB | 0 | ~29.1k | 0 |  |
| public.maintenance_records | 0 | 128.0 KB | 8.0 KB | 112.0 KB | 0 | ~500 | 0 |  |
| public.packaging_tasks | 0 | 112.0 KB | 0 B | 88.0 KB | 0 | ~4.5k | 0 |  |
| public.login_lockouts | ~80 | 104.0 KB | 16.0 KB | 48.0 KB | ~60 | ~10 | ~27.6k |  |
| public.blocked_ips | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | ~10 | ~11.6k |  |
| public.job_status_audit | 3 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | 0 |  |
| public.password_reset_requests | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | ~10 | 1 |  |
| public.query_telemetry | ~60 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~20 | ~170 |  |
| public.machine_health_metrics | 0 | 88.0 KB | 16.0 KB | 48.0 KB | 0 | ~10 | ~60 |  |
| public.packaging_defects | 0 | 88.0 KB | 8.0 KB | 72.0 KB | 0 | ~10 | 0 |  |
| public.technical_sheets | 0 | 88.0 KB | 0 B | 80.0 KB | 0 | ~9.1k | ~940 |  |
| public.tpm_notification_queue | 0 | 88.0 KB | 8.0 KB | 72.0 KB | 0 | ~5.4k | 0 |  |
| public.user_roles | 1 | 88.0 KB | 8.0 KB | 80.0 KB | 0 | ~36M | 0 |  |
| public.daily_summaries | 8 | 80.0 KB | 16.0 KB | 32.0 KB | 0 | ~10 | 9 |  |
| public.inventory_items | ~10 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~10.9k | ~98.4k |  |
| public.inventory_movements | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~9.1k | 0 |  |
| public.machine_downtime | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~10 | 0 |  |
| public.production_lots | 3 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~10 | ~30 |  |
| public.qr_scan_history | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~70 | ~30.3k |  |
| public.shipments | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~10 | 0 |  |
| public.operator_machines | 0 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | ~2.4k | ~9.1k |  |
| public.energy_consumption | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | 0 |  |
| public.erp_api_keys | 1 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | 0 |  |
| public.geo_blocking_logs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | ~20 |  |
| public.geo_blocking_rules | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | 0 |  |
| public.geo_blocking_settings | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~6.7k | 0 |  |
| public.job_status_history | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~40 | 0 |  |
| public.machine_event_audit | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | 0 |  |
| public.machines | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~26.6k | ~87.3k |  |
| public.maintenance_schedules | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~400 | 0 |  |
| public.production_losses | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~60 | 0 |  |
| public.push_subscriptions | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | ~22.2k |  |
| public.techniques | 6 | 64.0 KB | 8.0 KB | 16.0 KB | 0 | ~10.8k | 3 |  |
| public.tpm_notification_logs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~10 | 0 |  |
| public.user_devices | 8 | 64.0 KB | 8.0 KB | 48.0 KB | ~20 | ~6.7k | 0 |  |
| public.abc_activity_rates | 4 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | ~70 | 0 |  |
| public.cadastros_espelho | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | ~10 | ~30 |  |
| public.ip_allowlist | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | ~11.4k | 0 |  |
| public.operator_rankings | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | ~10 | ~570 |  |
| public.abc_activities | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~70 | 0 |  |
| public.business_config | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~12.6k | 0 |  |
| public.dashboard_layouts | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~540 | 0 |  |
| public.feature_flags | 3 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~6.6k | 0 |  |
| public.lot_components | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~10 | 0 |  |
| public.new_device_alerts | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~10 | 0 |  |
| public.packaging_task_checklist | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~10 | 0 |  |
| public.shipping_providers | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~40 | 0 |  |
| public.tpm_execution_alerts | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~10 | 0 |  |
| public.tpm_executions | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | ~10 | 0 |  |
| public.user_notification_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~10 | ~480 |  |
| public.autonomous_maintenance_checks | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public.machine_setting_profiles | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~20 | 0 |  |
| public.packaging_sla_overrides | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~1.9k | 0 |  |
| public.shift_occurrences | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public.shift_pending_tasks | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public.spc_measurements | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~10 | 0 |  |
| public.technical_message_feedback | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 9 | 0 |  |
| public.user_mfa_settings | 0 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | ~10 | ~30 |  |
| app_private.runtime_config | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~10 | ~51.3k |  |
| public.abc_cost_pools | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~70 | 0 |  |
| public.abc_job_costs | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | ~70 | 0 |  |
| public.backup_logs | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~60 | 0 |  |
| public.bitrix24_oauth_states | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~10 | 0 |  |
| public.cadastros_espelho_fontes | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~10 | 0 |  |
| public.energy_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.first_piece_approvals | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 9 | 0 |  |
| public.gamification_rewards | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~540 | 0 |  |
| public.lot_movements | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.maintenance_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~18.6k | 0 |  |
| public.maintenance_checklists | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~140 | 0 |  |
| public.maintenance_item_responses | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.maintenance_types | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~140 | 0 |  |
| public.operator_status_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | ~30 |  |
| public.packaging_checklist_items | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~10 | 0 |  |
| public.packaging_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~1.9k | 0 |  |
| public.pre_production_checklists | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.prediction_history | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.profiles | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~14.8k | ~16.9k |  |
| public.reward_redemptions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~540 | ~1k |  |
| public.spc_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.technical_sheet_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.technical_sheet_audit_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.technical_sheet_materials | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.technical_sheet_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.tpm_execution_audit_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.tpm_notification_templates_published | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~240 | 0 |  |
| public.webhook_deliveries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~10 | ~20 |  |
| public.autonomous_checklist_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.bitrix24_field_mappings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.dashboard_presets | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | ~50 |  |
| public.document_versions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.energy_targets | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.lot_quality_inspections | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.machine_predictions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~18.5k | 0 |  |
| public.maintenance_checklist_items | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.maintenance_sensor_readings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 9 |  |
| public.operator_goals | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~1.9k | 0 |  |
| public.operator_skills | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~40 | 0 |  |
| public.production_inks | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~20 | 0 |  |
| public.rate_limit_settings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~2.6k | 0 |  |
| public.report_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.shift_checklist_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.shift_handover_checklist | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.shift_handovers | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.spc_capability_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.spc_control_parameters | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.sync_agendamentos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.technical_conversations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | ~1.8k |  |
| public.technical_documents | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~40 | 0 |  |
| public.technical_messages | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.technical_sheet_favorites | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | ~10 | 0 |  |
| public.technical_sheet_steps | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.technical_sheet_tips | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.tpm_execution_parts | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.tpm_execution_supplies | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.tpm_parameter_alerts | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~40 | 0 |  |
| public.tpm_severity_configs | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | 0 |  |
| public.user_favorites | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~10 | ~1.9k |  |
| public.bitrix24_oauth_tokens | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.chat_messages | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.materials | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.operator_achievements | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~1.1k | 0 |  |
| public.product_categories | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~120 | 0 |  |
| public.rls_test_results | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.technical_sheet_checklist_progress | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 6 | 0 |  |
| public.tpm_notification_templates | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |
| public.webhook_endpoints | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~10 | 0 |  |


## Índices nunca usados (candidatos a remoção; ignore PK/UNIQUE)

| índice | tabela | tamanho |
|---|---|---|
| audit_log_actor_idx | public.audit_log | 448.0 KB |
| idx_cron_health_history_job_time | public.cron_health_history | 4.5 MB |
| idx_error_logs_user_id | public.error_logs | 11.9 MB |
| idx_push_notifications_status_created | public.push_notifications | 88.0 KB |
| idx_security_events_type_user | public.security_events | 88.0 KB |
| idx_security_events_user | public.security_events | 80.0 KB |
| idx_telemetry_traces_trace_id | public.telemetry_traces | 792.0 KB |


## Storage

| bucket | objetos (~) | tamanho |
|---|---|---|
| backups | ~60 | 8.0 MB |
| production-photos | 3 | 196 B |


## Auth (agregados)

| métrica | valor |
|---|---|
| usuários (~) | ~10 |
| confirmados (~) | ~10 |
| criados últimos 30d (~) | 0 |

| provider | usuários (~) |
|---|---|
| email | 5 |
| google | 3 |


## Consultas mais custosas (pg_stat_statements, desde o último reset)
| role | chamadas (~) | total ms (~) | média ms | query |
|---|---|---|---|---|
| authenticated | ~7.4k | ~2.3M | 315.00 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~3.6k | ~1.2M | 336.86 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~1.8k | ~651.6k | 364.03 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~830 | ~395.5k | 478.24 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~25.2k | ~275.7k | 10.94 | `WITH pgrst_source AS ( SELECT "public"."role_permissions"."permission" FROM "public"."role_permissions" WHERE "public"."role_permissions"."role" = $1 LIMIT $2 OFFSET $3 ) SELECT $4::bigint AS total_result_set, pg_catalog` |
| authenticated | ~2.8k | ~155.1k | 55.93 | `WITH pgrst_source AS ( SELECT "public"."jobs".* FROM "public"."jobs" ORDER BY "public"."jobs"."created_at" DESC LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, co` |
| authenticated | ~9.1k | ~148.2k | 16.26 | `WITH pgrst_source AS ( SELECT "public"."inventory_movements".*, row_to_json("inventory_movements_profiles_1".*)::jsonb AS "profiles", row_to_json("inventory_movements_inventory_items_1".*)::jsonb AS "inventory_items" FRO` |
| authenticated | ~530 | ~148.1k | 278.85 | `WITH pgrst_source AS ( SELECT "public"."jobs"."id", "public"."jobs"."order_number", "public"."jobs"."client", "public"."jobs"."product", "public"."jobs"."status", "public"."jobs"."updated_at" FROM "public"."jobs" ORDER B` |
| postgres | ~860 | ~142.1k | 164.84 | `select public.snapshot_cron_health()` |
| authenticated | ~9.1k | ~140.1k | 15.41 | `WITH pgrst_source AS ( SELECT "public"."business_config".* FROM "public"."business_config" LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_post` |
| postgres | ~12.9k | ~107.3k | 8.30 | `SELECT public.dispatch_pending_push()` |
| authenticated | ~830 | ~94.5k | 114.46 | `WITH pgrst_source AS ( SELECT "public"."jobs".* FROM "public"."jobs" ORDER BY "public"."jobs"."created_at" DESC LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, co` |
| authenticated | ~9.1k | ~68.1k | 7.47 | `WITH pgrst_source AS ( SELECT "public"."inventory_items".* FROM "public"."inventory_items" ORDER BY "public"."inventory_items"."name" ASC , "public"."inventory_items"."id" ASC LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS to` |
| authenticated | ~9.1k | ~63.9k | 7.02 | `WITH pgrst_source AS ( SELECT "public"."inventory_items"."id", "public"."inventory_items"."name", "public"."inventory_items"."current_stock", "public"."inventory_items"."min_stock_level" FROM "public"."inventory_items" W` |
| authenticated | ~10.4k | ~59.8k | 5.74 | `WITH pgrst_source AS (SELECT "pgrst_call".* FROM "public"."escalate_job_priorities"() pgrst_call) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_postgrest_t), $4) ` |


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
| supabase_auth_admin | idle | 2 |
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
      "connected_cluster": 2,
      "db_connected": true,
      "healthy": true,
      "node": "realtime@2600:1f18:67fc:ac01:936:aabc:a6a0:87b2",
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
