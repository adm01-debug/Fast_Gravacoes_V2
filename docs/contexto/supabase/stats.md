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
| public.error_logs | ~1.4M | 1.3 GB | 1.2 GB | 173.0 MB | 0 | 2 | ~100 | 2026-12-14 |
| public.cron_health_history | ~52.3k | 16.2 MB | 9.1 MB | 7.1 MB | ~8.1k | 2 | ~370 |  |
| public.rate_limit_logs | ~15.5k | 6.8 MB | 3.6 MB | 3.2 MB | 0 | 2 | ~15.3k | 2026-12-14 |
| public.telemetry_traces | ~5.8k | 5.3 MB | 2.6 MB | 2.7 MB | 0 | 2 | 3 | 2026-12-14 |
| public.edge_health_history | ~2.5k | 2.5 MB | 2.2 MB | 272.0 KB | 0 | 2 | ~80 |  |
| public.audit_log | ~830 | 2.0 MB | 1.2 MB | 744.0 KB | 0 | 2 | ~620 |  |
| public.login_audit | ~2.2k | 1.7 MB | 1.4 MB | 240.0 KB | 0 | ~50 | ~50 | 2026-12-14 |
| public.push_notifications | ~2.1k | 1.4 MB | 1.0 MB | 344.0 KB | 0 | 4 | ~15.8k |  |
| public.security_events | ~1.6k | 1.4 MB | 888.0 KB | 496.0 KB | 5 | 2 | ~60 | 2026-12-14 |
| public.kpi_alerts | ~7.1k | 1.3 MB | 888.0 KB | 392.0 KB | 0 | ~60 | 0 |  |
| public.system_metrics | ~2.6k | 1.0 MB | 840.0 KB | 152.0 KB | 0 | ~50 | 0 |  |
| public.jobs | ~800 | 736.0 KB | 256.0 KB | 472.0 KB | 0 | ~1.1k | ~47.6k |  |
| public.cron_p95_daily | ~640 | 288.0 KB | 128.0 KB | 120.0 KB | 0 | 2 | ~140 |  |
| public.archived_jobs | 0 | 256.0 KB | 8.0 KB | 240.0 KB | 0 | 2 | ~30 |  |
| public.bitrix24_sync_history | ~500 | 240.0 KB | 128.0 KB | 80.0 KB | 0 | 2 | 0 |  |
| public.efficiency_alert_history | 1 | 192.0 KB | 16.0 KB | 136.0 KB | 0 | ~4.4k | ~2.2k |  |
| public.webhook_logs | 0 | 192.0 KB | 0 B | 88.0 KB | 0 | 4 | 2 |  |
| public.csp_violation_reports | 0 | 136.0 KB | 56.0 KB | 48.0 KB | 0 | 2 | 0 |  |
| public.role_permissions | ~170 | 136.0 KB | 24.0 KB | 80.0 KB | 0 | ~24.6k | 0 |  |
| public.maintenance_records | 0 | 128.0 KB | 8.0 KB | 112.0 KB | 0 | ~470 | 0 |  |
| public.packaging_tasks | 0 | 112.0 KB | 0 B | 88.0 KB | 0 | ~2.1k | 0 |  |
| public.login_lockouts | ~80 | 104.0 KB | 16.0 KB | 48.0 KB | ~30 | 2 | ~16.2k |  |
| public.blocked_ips | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | 2 | ~7.1k |  |
| public.job_status_audit | 3 | 96.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | 0 |  |
| public.password_reset_requests | 0 | 96.0 KB | 8.0 KB | 80.0 KB | 0 | 2 | 0 |  |
| public.query_telemetry | ~60 | 96.0 KB | 16.0 KB | 48.0 KB | 0 | ~10 | ~140 |  |
| public.packaging_defects | 0 | 88.0 KB | 8.0 KB | 72.0 KB | 0 | 2 | 0 |  |
| public.technical_sheets | 0 | 88.0 KB | 0 B | 80.0 KB | 0 | ~4.7k | ~850 |  |
| public.tpm_notification_queue | 0 | 88.0 KB | 8.0 KB | 72.0 KB | 0 | ~580 | 0 |  |
| public.user_roles | 1 | 88.0 KB | 8.0 KB | 80.0 KB | 0 | ~22.8M | 0 |  |
| public.inventory_items | ~10 | 80.0 KB | 8.0 KB | 32.0 KB | 0 | ~6.5k | ~49.4k |  |
| public.inventory_movements | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~4.7k | 0 |  |
| public.machine_downtime | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 2 | 0 |  |
| public.production_lots | 3 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 2 | ~30 |  |
| public.qr_scan_history | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | ~60 | ~4.7k |  |
| public.shipments | 0 | 80.0 KB | 8.0 KB | 64.0 KB | 0 | 2 | 0 |  |
| public.operator_machines | 0 | 72.0 KB | 8.0 KB | 64.0 KB | 0 | ~2.3k | ~4.7k |  |
| public.energy_consumption | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | 0 |  |
| public.erp_api_keys | 1 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | 0 |  |
| public.geo_blocking_logs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | 2 |  |
| public.geo_blocking_rules | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | 0 |  |
| public.geo_blocking_settings | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~4.4k | 0 |  |
| public.job_status_history | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~30 | 0 |  |
| public.machine_event_audit | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | 0 |  |
| public.machines | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~13.6k | ~46.9k |  |
| public.maintenance_schedules | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~160 | 0 |  |
| public.production_losses | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | ~50 | 0 |  |
| public.push_subscriptions | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | ~16.8k |  |
| public.techniques | 6 | 64.0 KB | 8.0 KB | 16.0 KB | 0 | ~4.6k | 0 |  |
| public.tpm_notification_logs | 0 | 64.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | 0 |  |
| public.user_devices | 6 | 64.0 KB | 8.0 KB | 48.0 KB | 7 | ~2.2k | 0 |  |
| public.abc_activity_rates | 4 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | ~60 | 0 |  |
| public.cadastros_espelho | 0 | 56.0 KB | 0 B | 48.0 KB | 0 | 2 | ~30 |  |
| public.ip_allowlist | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | ~6.8k | 0 |  |
| public.machine_health_metrics | 0 | 56.0 KB | 8.0 KB | 48.0 KB | 0 | 2 | 7 |  |
| public.operator_rankings | 0 | 56.0 KB | 8.0 KB | 40.0 KB | 0 | 2 | ~540 |  |
| public.abc_activities | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~60 | 0 |  |
| public.business_config | 7 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~5.1k | 0 |  |
| public.daily_summaries | 8 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 2 | 1 |  |
| public.dashboard_layouts | 1 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~510 | 0 |  |
| public.feature_flags | 3 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~4.4k | 0 |  |
| public.lot_components | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 2 | 0 |  |
| public.new_device_alerts | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 2 | 0 |  |
| public.packaging_task_checklist | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 2 | 0 |  |
| public.shipping_providers | 4 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | ~30 | 0 |  |
| public.tpm_execution_alerts | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 2 | 0 |  |
| public.tpm_executions | 0 | 48.0 KB | 0 B | 40.0 KB | 0 | 2 | 0 |  |
| public.user_notification_settings | 0 | 48.0 KB | 8.0 KB | 32.0 KB | 0 | 2 | ~90 |  |
| public.autonomous_maintenance_checks | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 2 | 0 |  |
| public.machine_setting_profiles | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 6 | 0 |  |
| public.packaging_sla_overrides | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | ~1.8k | 0 |  |
| public.shift_occurrences | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 2 | 0 |  |
| public.shift_pending_tasks | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 2 | 0 |  |
| public.spc_measurements | 0 | 40.0 KB | 0 B | 32.0 KB | 0 | 2 | 0 |  |
| public.user_mfa_settings | 0 | 40.0 KB | 8.0 KB | 32.0 KB | 0 | 2 | ~30 |  |
| app_private.runtime_config | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 2 | ~5.1k |  |
| public.abc_cost_pools | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~60 | 0 |  |
| public.abc_job_costs | 0 | 32.0 KB | 0 B | 32.0 KB | 0 | ~60 | 0 |  |
| public.backup_logs | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~50 | 0 |  |
| public.bitrix24_oauth_states | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 2 | 0 |  |
| public.cadastros_espelho_fontes | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 2 | 0 |  |
| public.energy_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.gamification_rewards | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~510 | 0 |  |
| public.lot_movements | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.maintenance_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~9.4k | 0 |  |
| public.maintenance_checklists | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~130 | 0 |  |
| public.maintenance_item_responses | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.maintenance_types | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~130 | 0 |  |
| public.operator_status_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | ~30 |  |
| public.packaging_checklist_items | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | 2 | 0 |  |
| public.packaging_settings | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~1.8k | 0 |  |
| public.pre_production_checklists | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.prediction_history | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.profiles | 0 | 32.0 KB | 8.0 KB | 16.0 KB | 0 | ~5.7k | ~11.9k |  |
| public.reward_redemptions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~510 | ~980 |  |
| public.spc_alerts | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.technical_sheet_audit | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.technical_sheet_audit_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.technical_sheet_materials | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.technical_sheet_versions | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.tpm_execution_audit_logs | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.tpm_notification_templates_published | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | ~20 | 0 |  |
| public.webhook_deliveries | 0 | 32.0 KB | 0 B | 24.0 KB | 0 | 2 | 2 |  |
| public.autonomous_checklist_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.bitrix24_field_mappings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.dashboard_presets | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | ~50 |  |
| public.document_versions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.energy_targets | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.lot_quality_inspections | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 3 | 0 |  |
| public.machine_predictions | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~9.3k | 0 |  |
| public.maintenance_checklist_items | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.maintenance_sensor_readings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 1 |  |
| public.operator_goals | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~1.8k | 0 |  |
| public.operator_skills | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~30 | 0 |  |
| public.production_inks | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 4 | 0 |  |
| public.rate_limit_settings | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.report_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.shift_checklist_templates | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.shift_handover_checklist | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.shift_handovers | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.spc_capability_history | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.spc_control_parameters | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.sync_agendamentos | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.technical_conversations | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | ~1.8k |  |
| public.technical_documents | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~30 | 0 |  |
| public.technical_messages | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.technical_sheet_favorites | 0 | 24.0 KB | 0 B | 24.0 KB | 0 | 2 | 0 |  |
| public.technical_sheet_steps | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.technical_sheet_tips | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.tpm_execution_parts | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.tpm_execution_supplies | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.tpm_parameter_alerts | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | ~30 | 0 |  |
| public.tpm_severity_configs | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | 0 |  |
| public.user_favorites | 0 | 24.0 KB | 0 B | 16.0 KB | 0 | 2 | ~1.8k |  |
| public.bitrix24_oauth_tokens | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 2 | 0 |  |
| public.chat_messages | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 2 | 0 |  |
| public.materials | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~110 | 0 |  |
| public.operator_achievements | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~1k | 0 |  |
| public.product_categories | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | ~110 | 0 |  |
| public.rls_test_results | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 2 | 0 |  |
| public.tpm_notification_templates | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 2 | 0 |  |
| public.webhook_endpoints | 0 | 16.0 KB | 0 B | 8.0 KB | 0 | 2 | 0 |  |


## Índices nunca usados (candidatos a remoção; ignore PK/UNIQUE)

| índice | tabela | tamanho |
|---|---|---|
| audit_log_actor_idx | public.audit_log | 448.0 KB |
| idx_cron_health_history_job_time | public.cron_health_history | 3.3 MB |
| idx_error_logs_user_id | public.error_logs | 11.9 MB |
| idx_kpi_alerts_machine_id | public.kpi_alerts | 80.0 KB |
| idx_rate_limit_logs_user_id | public.rate_limit_logs | 352.0 KB |
| idx_telemetry_traces_service_created | public.telemetry_traces | 928.0 KB |
| idx_telemetry_traces_trace_id | public.telemetry_traces | 792.0 KB |


## Storage

| bucket | objetos (~) | tamanho |
|---|---|---|
| backups | ~20 | 2.9 MB |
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
| authenticated | ~2.9k | ~1.1M | 372.22 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~1.8k | ~651.6k | 364.03 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~1.4k | ~651k | 469.73 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~830 | ~395.5k | 478.24 | `WITH pgrst_source AS ( SELECT "public"."jobs".*, row_to_json("jobs_machines_1".*)::jsonb AS "machines" FROM "public"."jobs" LEFT JOIN LATERAL ( SELECT "machines_1"."name", "machines_1"."code" FROM "public"."machines" AS ` |
| authenticated | ~24.6k | ~269.2k | 10.94 | `WITH pgrst_source AS ( SELECT "public"."role_permissions"."permission" FROM "public"."role_permissions" WHERE "public"."role_permissions"."role" = $1 LIMIT $2 OFFSET $3 ) SELECT $4::bigint AS total_result_set, pg_catalog` |
| authenticated | ~510 | ~147.7k | 289.55 | `WITH pgrst_source AS ( SELECT "public"."jobs"."id", "public"."jobs"."order_number", "public"."jobs"."client", "public"."jobs"."product", "public"."jobs"."status", "public"."jobs"."updated_at" FROM "public"."jobs" ORDER B` |
| authenticated | ~1.2k | ~143.4k | 123.92 | `WITH pgrst_source AS ( SELECT "public"."jobs".* FROM "public"."jobs" ORDER BY "public"."jobs"."created_at" DESC LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, co` |
| authenticated | ~830 | ~94.5k | 114.46 | `WITH pgrst_source AS ( SELECT "public"."jobs".* FROM "public"."jobs" ORDER BY "public"."jobs"."created_at" DESC LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, co` |
| authenticated | ~4.7k | ~79.9k | 17.16 | `WITH pgrst_source AS ( SELECT "public"."inventory_movements".*, row_to_json("inventory_movements_profiles_1".*)::jsonb AS "profiles", row_to_json("inventory_movements_inventory_items_1".*)::jsonb AS "inventory_items" FRO` |
| authenticated | ~4.7k | ~70.6k | 15.16 | `WITH pgrst_source AS ( SELECT "public"."business_config".* FROM "public"."business_config" LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS total_result_set, pg_catalog.count(_postgrest_t) AS page_total, coalesce(json_agg(_post` |
| authenticated | ~50 | ~30.1k | 627.79 | `WITH pgrst_source AS ( SELECT "public"."system_metrics"."id", "public"."system_metrics"."collected_at", "public"."system_metrics"."metrics" FROM "public"."system_metrics" ORDER BY "public"."system_metrics"."collected_at"` |
| authenticated | ~4.7k | ~26.5k | 5.70 | `WITH pgrst_source AS ( SELECT "public"."inventory_items".* FROM "public"."inventory_items" ORDER BY "public"."inventory_items"."name" ASC , "public"."inventory_items"."id" ASC LIMIT $1 OFFSET $2 ) SELECT $3::bigint AS to` |
| authenticated | ~4.7k | ~23.4k | 5.02 | `WITH pgrst_source AS ( SELECT "public"."inventory_items"."id", "public"."inventory_items"."name", "public"."inventory_items"."current_stock", "public"."inventory_items"."min_stock_level" FROM "public"."inventory_items" W` |
| authenticated | ~70 | ~21.6k | 303.94 | `WITH pgrst_source AS ( SELECT "public"."cron_health_history"."id", "public"."cron_health_history"."jobid", "public"."cron_health_history"."jobname", "public"."cron_health_history"."consecutive_failures", "public"."cron_h` |
| authenticated | ~4.7k | ~21.3k | 4.57 | `WITH pgrst_source AS ( SELECT "public"."push_notifications".* FROM "public"."push_notifications" WHERE ( "public"."push_notifications"."data"->>$1 IS NULL OR "public"."push_notifications"."data"->>$2 <> $3) AND "public".` |


## Conexões
| usuário | estado | n |
|---|---|---|
| authenticator | idle | 20 |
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
      "connected_cluster": 1,
      "db_connected": true,
      "healthy": true,
      "node": "realtime@2600:1f18:67fc:ac01:9ca3:5da7:1f94:1240",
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
