# Tabelas

Um arquivo por tabela em `tables/<schema>/<tabela>.md` (colunas, constraints, índices, RLS/policies, triggers, grants). Métricas de volume em `stats.md`.

| tabela | tipo | RLS | policies | colunas | realtime | comentário |
|---|---|---|---|---|---|---|
| [app_private.runtime_config](tables/app_private/runtime_config.md) | table | não | 0 | 2 | não |  |
| [public.abc_activities](tables/public/abc_activities.md) | table | sim | 2 | 8 | não |  |
| [public.abc_activity_rates](tables/public/abc_activity_rates.md) | table | sim | 2 | 8 | não |  |
| [public.abc_cost_pools](tables/public/abc_cost_pools.md) | table | sim | 2 | 8 | não |  |
| [public.abc_job_costs](tables/public/abc_job_costs.md) | table | sim | 2 | 9 | não |  |
| [public.archived_jobs](tables/public/archived_jobs.md) | table | sim | 3 | 36 | não |  |
| [public.audit_log](tables/public/audit_log.md) | table | sim | 4 | 13 | não |  |
| [public.autonomous_checklist_templates](tables/public/autonomous_checklist_templates.md) | table | sim | 3 | 9 | não | A.4.62: checklist de manutenção autônoma por máquina. items = [{id,label,obrigatorio,tipo,unidade,min,max}]. |
| [public.autonomous_maintenance_checks](tables/public/autonomous_maintenance_checks.md) | table | sim | 3 | 13 | não | A.4.62: uma linha por execução de manutenção autônoma do operador. abnormality_found gera alerta no painel de manutenção. |
| [public.backup_logs](tables/public/backup_logs.md) | table | sim | 3 | 7 | não | A.4.15: uma linha por execução de backup-scheduler. Retenção 30 dias (prune no próprio job e no cleanup semanal). storage_path aponta os arquivos <tabela>.json no balde backups. |
| [public.bitrix24_field_mappings](tables/public/bitrix24_field_mappings.md) | table | sim | 2 | 8 | não |  |
| [public.bitrix24_oauth_states](tables/public/bitrix24_oauth_states.md) | table | sim | 1 | 2 | não |  |
| [public.bitrix24_oauth_tokens](tables/public/bitrix24_oauth_tokens.md) | table | sim | 1 | 6 | não |  |
| [public.bitrix24_sync_history](tables/public/bitrix24_sync_history.md) | table | sim | 3 | 10 | não |  |
| [public.blocked_ips](tables/public/blocked_ips.md) | table | sim | 2 | 11 | sim |  |
| [public.business_config](tables/public/business_config.md) | table | sim | 3 | 5 | não |  |
| [public.cadastros_espelho](tables/public/cadastros_espelho.md) | table | sim | 1 | 9 | não | Espelho somente leitura de cadastros de outros sistemas. A fonte é Singu V2 (empresas/contatos), Promo Gifts V4 (produtos) e Departamento Pessoal V3 (colaboradores). Não editar aqui: a alteração se faz na origem e volta pelo sync. |
| [public.cadastros_espelho_fontes](tables/public/cadastros_espelho_fontes.md) | table | sim | 0 | 5 | não | Último lote entregue pelo sistema de origem. O coletor de cada origem (Singu V2, Promo Gifts V4, DP V3) grava aqui; o Fast_Gravacoes_V2 nunca inventa cadastro. |
| [public.chat_messages](tables/public/chat_messages.md) | table | sim | 3 | 7 | sim |  |
| [public.cron_health_history](tables/public/cron_health_history.md) | table | sim | 3 | 14 | não |  |
| [public.cron_p95_daily](tables/public/cron_p95_daily.md) | table | sim | 3 | 11 | não |  |
| [public.csp_violation_reports](tables/public/csp_violation_reports.md) | table | sim | 1 | 15 | não | Relatórios de violação de CSP coletados pela edge function csp-report (report-uri). Sem policy de INSERT/UPDATE/DELETE: apenas service role grava; leitura para coordinator/manager/admin. |
| [public.daily_summaries](tables/public/daily_summaries.md) | table | sim | 2 | 5 | sim |  |
| [public.dashboard_layouts](tables/public/dashboard_layouts.md) | table | sim | 4 | 5 | não |  |
| [public.dashboard_presets](tables/public/dashboard_presets.md) | table | sim | 4 | 8 | não |  |
| [public.document_versions](tables/public/document_versions.md) | table | sim | 2 | 10 | não |  |
| [public.edge_health_history](tables/public/edge_health_history.md) | table | sim | 3 | 7 | não |  |
| [public.efficiency_alert_history](tables/public/efficiency_alert_history.md) | table | sim | 3 | 13 | sim |  |
| [public.energy_alerts](tables/public/energy_alerts.md) | table | sim | 6 | 11 | não |  |
| [public.energy_consumption](tables/public/energy_consumption.md) | table | sim | 5 | 13 | não |  |
| [public.energy_targets](tables/public/energy_targets.md) | table | sim | 5 | 11 | não |  |
| [public.erp_api_keys](tables/public/erp_api_keys.md) | table | sim | 3 | 7 | não | Chaves de API do ERP (edge function erp-api). Guarda somente o SHA-256 da chave (coluna key_hash); a chave original nunca e persistida. |
| [public.error_logs](tables/public/error_logs.md) | table | sim | 3 | 8 | não |  |
| [public.feature_flags](tables/public/feature_flags.md) | table | sim | 2 | 7 | não |  |
| [public.first_piece_approvals](tables/public/first_piece_approvals.md) | table | sim | 3 | 10 | não | FAST[17]: primeira peca de cada OS. Foto obrigatoria (1 a 6); so a peca aprovada libera o fechamento da gravacao e o lote. Reprovacao exige motivo e nova peca. |
| [public.gamification_rewards](tables/public/gamification_rewards.md) | table | sim | 1 | 9 | não |  |
| [public.geo_blocking_logs](tables/public/geo_blocking_logs.md) | table | sim | 1 | 9 | não |  |
| [public.geo_blocking_rules](tables/public/geo_blocking_rules.md) | table | sim | 3 | 9 | não |  |
| [public.geo_blocking_settings](tables/public/geo_blocking_settings.md) | table | sim | 3 | 7 | não |  |
| [public.inventory_items](tables/public/inventory_items.md) | table | sim | 2 | 16 | sim |  |
| [public.inventory_movements](tables/public/inventory_movements.md) | table | sim | 3 | 10 | sim |  |
| [public.ip_allowlist](tables/public/ip_allowlist.md) | table | sim | 2 | 9 | não |  |
| [public.job_status_audit](tables/public/job_status_audit.md) | table | sim | 2 | 10 | não | Etapa 108: trilha DESCONTINUADA (somente leitura). O historico vivo de status e public.job_status_history; audit_log guarda a trilha completa. Linhas antigas preservadas. |
| [public.job_status_history](tables/public/job_status_history.md) | table | sim | 1 | 6 | não |  |
| [public.jobs](tables/public/jobs.md) | table | sim | 5 | 35 | sim |  |
| [public.kpi_alerts](tables/public/kpi_alerts.md) | table | sim | 1 | 8 | não |  |
| [public.login_audit](tables/public/login_audit.md) | table | sim | 2 | 8 | não |  |
| [public.login_lockouts](tables/public/login_lockouts.md) | table | sim | 1 | 9 | não |  |
| [public.lot_components](tables/public/lot_components.md) | table | sim | 2 | 12 | não |  |
| [public.lot_movements](tables/public/lot_movements.md) | table | sim | 2 | 11 | sim |  |
| [public.lot_quality_inspections](tables/public/lot_quality_inspections.md) | table | sim | 4 | 12 | não |  |
| [public.machine_downtime](tables/public/machine_downtime.md) | table | sim | 4 | 9 | não |  |
| [public.machine_event_audit](tables/public/machine_event_audit.md) | table | sim | 1 | 7 | não |  |
| [public.machine_health_metrics](tables/public/machine_health_metrics.md) | table | sim | 2 | 14 | não |  |
| [public.machine_predictions](tables/public/machine_predictions.md) | table | sim | 2 | 14 | sim |  |
| [public.machine_setting_profiles](tables/public/machine_setting_profiles.md) | table | sim | 3 | 15 | não | Biblioteca de configuracoes de maquina do Fast (DD-37): perfil de laser e arquivo de configuracao. |
| [public.machines](tables/public/machines.md) | table | sim | 2 | 6 | sim |  |
| [public.maintenance_alerts](tables/public/maintenance_alerts.md) | table | sim | 3 | 10 | sim |  |
| [public.maintenance_checklist_items](tables/public/maintenance_checklist_items.md) | table | sim | 2 | 11 | não |  |
| [public.maintenance_checklists](tables/public/maintenance_checklists.md) | table | sim | 2 | 10 | não |  |
| [public.maintenance_item_responses](tables/public/maintenance_item_responses.md) | table | sim | 4 | 9 | não |  |
| [public.maintenance_records](tables/public/maintenance_records.md) | table | sim | 3 | 29 | sim |  |
| [public.maintenance_schedules](tables/public/maintenance_schedules.md) | table | sim | 4 | 13 | sim |  |
| [public.maintenance_sensor_readings](tables/public/maintenance_sensor_readings.md) | table | sim | 4 | 12 | não | Leituras de telemetria por maquina. `source` separa medicao real de simulacao: nunca apresentar source=simulado como leitura de sensor. |
| [public.maintenance_types](tables/public/maintenance_types.md) | table | sim | 2 | 6 | não |  |
| [public.materials](tables/public/materials.md) | table | sim | 2 | 5 | sim |  |
| [public.new_device_alerts](tables/public/new_device_alerts.md) | table | sim | 3 | 10 | não |  |
| [public.operator_achievements](tables/public/operator_achievements.md) | table | sim | 2 | 12 | não |  |
| [public.operator_goals](tables/public/operator_goals.md) | table | sim | 2 | 9 | sim |  |
| [public.operator_machines](tables/public/operator_machines.md) | table | sim | 2 | 5 | sim |  |
| [public.operator_rankings](tables/public/operator_rankings.md) | table | sim | 2 | 11 | não |  |
| [public.operator_skills](tables/public/operator_skills.md) | table | sim | 2 | 8 | não |  |
| [public.operator_status_audit](tables/public/operator_status_audit.md) | table | sim | 2 | 8 | não |  |
| [public.packaging_checklist_items](tables/public/packaging_checklist_items.md) | table | sim | 2 | 8 | não |  |
| [public.packaging_defects](tables/public/packaging_defects.md) | table | sim | 8 | 13 | sim |  |
| [public.packaging_settings](tables/public/packaging_settings.md) | table | sim | 2 | 10 | não |  |
| [public.packaging_sla_overrides](tables/public/packaging_sla_overrides.md) | table | sim | 4 | 12 | não |  |
| [public.packaging_task_checklist](tables/public/packaging_task_checklist.md) | table | sim | 2 | 9 | não |  |
| [public.packaging_tasks](tables/public/packaging_tasks.md) | table | sim | 7 | 19 | sim |  |
| [public.password_reset_requests](tables/public/password_reset_requests.md) | table | sim | 3 | 10 | sim |  |
| [public.pre_production_checklists](tables/public/pre_production_checklists.md) | table | sim | 3 | 17 | não |  |
| [public.prediction_history](tables/public/prediction_history.md) | table | sim | 2 | 10 | não |  |
| [public.product_categories](tables/public/product_categories.md) | table | sim | 2 | 5 | sim |  |
| [public.production_inks](tables/public/production_inks.md) | table | sim | 3 | 9 | não | Biblioteca de tintas do Fast (DD-37). A ficha tecnica aponta para uma tinta daqui. |
| [public.production_losses](tables/public/production_losses.md) | table | sim | 2 | 8 | não |  |
| [public.production_lots](tables/public/production_lots.md) | table | sim | 2 | 15 | sim |  |
| [public.profiles](tables/public/profiles.md) | table | sim | 8 | 6 | sim |  |
| [public.push_notifications](tables/public/push_notifications.md) | table | sim | 4 | 10 | sim |  |
| [public.push_subscriptions](tables/public/push_subscriptions.md) | table | sim | 1 | 7 | não |  |
| [public.qr_scan_history](tables/public/qr_scan_history.md) | table | sim | 2 | 7 | sim |  |
| [public.query_telemetry](tables/public/query_telemetry.md) | table | sim | 2 | 13 | não |  |
| [public.rate_limit_logs](tables/public/rate_limit_logs.md) | table | sim | 1 | 10 | não |  |
| [public.rate_limit_settings](tables/public/rate_limit_settings.md) | table | sim | 2 | 9 | não |  |
| [public.report_templates](tables/public/report_templates.md) | table | sim | 4 | 10 | não |  |
| [public.reward_redemptions](tables/public/reward_redemptions.md) | table | sim | 4 | 6 | não |  |
| [public.rls_test_results](tables/public/rls_test_results.md) | table | sim | 1 | 8 | não |  |
| [public.role_permissions](tables/public/role_permissions.md) | table | sim | 2 | 9 | não |  |
| [public.security_events](tables/public/security_events.md) | table | sim | 1 | 9 | sim | Trilha de segurança (BD-12/218). Escrita exclusiva do servidor via edge function security-alert; SELECT conforme policies existentes. |
| [public.shift_checklist_templates](tables/public/shift_checklist_templates.md) | table | sim | 2 | 10 | não |  |
| [public.shift_handover_checklist](tables/public/shift_handover_checklist.md) | table | sim | 4 | 8 | não |  |
| [public.shift_handovers](tables/public/shift_handovers.md) | table | sim | 3 | 14 | sim |  |
| [public.shift_occurrences](tables/public/shift_occurrences.md) | table | sim | 5 | 14 | não |  |
| [public.shift_pending_tasks](tables/public/shift_pending_tasks.md) | table | sim | 6 | 13 | sim |  |
| [public.shipments](tables/public/shipments.md) | table | sim | 2 | 18 | sim |  |
| [public.shipping_providers](tables/public/shipping_providers.md) | table | sim | 2 | 7 | sim |  |
| [public.spc_alerts](tables/public/spc_alerts.md) | table | sim | 2 | 14 | não |  |
| [public.spc_capability_history](tables/public/spc_capability_history.md) | table | sim | 2 | 12 | não |  |
| [public.spc_control_parameters](tables/public/spc_control_parameters.md) | table | sim | 2 | 17 | não |  |
| [public.spc_measurements](tables/public/spc_measurements.md) | table | sim | 3 | 16 | não |  |
| [public.sync_agendamentos](tables/public/sync_agendamentos.md) | table | sim | 4 | 9 | não | Agenda de sincronizacao com sistemas externos; o job real vive no pg_cron. |
| [public.system_metrics](tables/public/system_metrics.md) | table | sim | 3 | 3 | não |  |
| [public.technical_conversations](tables/public/technical_conversations.md) | table | sim | 4 | 5 | sim |  |
| [public.technical_documents](tables/public/technical_documents.md) | table | sim | 2 | 18 | não |  |
| [public.technical_message_feedback](tables/public/technical_message_feedback.md) | table | sim | 4 | 6 | não | Avaliacao (👍/👎) das respostas do assistente tecnico sobre a maquina (A.11.18). |
| [public.technical_messages](tables/public/technical_messages.md) | table | sim | 2 | 5 | não |  |
| [public.technical_sheet_audit](tables/public/technical_sheet_audit.md) | table | sim | 1 | 8 | não |  |
| [public.technical_sheet_audit_logs](tables/public/technical_sheet_audit_logs.md) | table | sim | 3 | 6 | não |  |
| [public.technical_sheet_checklist_progress](tables/public/technical_sheet_checklist_progress.md) | table | sim | 2 | 4 | não | Progresso do checklist de qualidade da ficha tecnica por usuario (A.12.3). |
| [public.technical_sheet_favorites](tables/public/technical_sheet_favorites.md) | table | sim | 1 | 4 | não |  |
| [public.technical_sheet_materials](tables/public/technical_sheet_materials.md) | table | sim | 2 | 8 | não |  |
| [public.technical_sheet_steps](tables/public/technical_sheet_steps.md) | table | sim | 2 | 8 | não |  |
| [public.technical_sheet_tips](tables/public/technical_sheet_tips.md) | table | sim | 2 | 5 | não |  |
| [public.technical_sheet_versions](tables/public/technical_sheet_versions.md) | table | sim | 2 | 6 | não |  |
| [public.technical_sheets](tables/public/technical_sheets.md) | table | sim | 3 | 42 | sim |  |
| [public.techniques](tables/public/techniques.md) | table | sim | 2 | 9 | sim | Dicionario de tecnicas de personalizacao. Ids em minusculas sem acento; o Promo Design mapeia o texto livre da OS para estes ids via integration_technique_map. |
| [public.telemetry_traces](tables/public/telemetry_traces.md) | table | sim | 2 | 10 | não |  |
| [public.tpm_execution_alerts](tables/public/tpm_execution_alerts.md) | table | sim | 4 | 12 | não |  |
| [public.tpm_execution_audit_logs](tables/public/tpm_execution_audit_logs.md) | table | sim | 1 | 7 | não |  |
| [public.tpm_execution_parts](tables/public/tpm_execution_parts.md) | table | sim | 4 | 8 | não |  |
| [public.tpm_execution_supplies](tables/public/tpm_execution_supplies.md) | table | sim | 4 | 7 | não |  |
| [public.tpm_executions](tables/public/tpm_executions.md) | table | sim | 4 | 19 | não | Cópia congelada da execução de TPM no momento da aprovação (mesmo id de maintenance_records). Escrita só pelo gatilho trg_freeze_tpm_execution_on_approval. |
| [public.tpm_notification_logs](tables/public/tpm_notification_logs.md) | table | sim | 1 | 13 | não |  |
| [public.tpm_notification_queue](tables/public/tpm_notification_queue.md) | table | sim | 4 | 15 | não |  |
| [public.tpm_notification_templates](tables/public/tpm_notification_templates.md) | table | sim | 2 | 10 | não |  |
| [public.tpm_notification_templates_published](tables/public/tpm_notification_templates_published.md) | table | sim | 2 | 7 | não |  |
| [public.tpm_parameter_alerts](tables/public/tpm_parameter_alerts.md) | table | sim | 3 | 13 | sim |  |
| [public.tpm_severity_configs](tables/public/tpm_severity_configs.md) | table | sim | 4 | 8 | não |  |
| [public.user_devices](tables/public/user_devices.md) | table | sim | 4 | 14 | não |  |
| [public.user_favorites](tables/public/user_favorites.md) | table | sim | 3 | 5 | sim |  |
| [public.user_mfa_settings](tables/public/user_mfa_settings.md) | table | sim | 4 | 7 | não |  |
| [public.user_notification_settings](tables/public/user_notification_settings.md) | table | sim | 3 | 11 | não |  |
| [public.user_roles](tables/public/user_roles.md) | table | sim | 11 | 5 | não |  |
| [public.webhook_deliveries](tables/public/webhook_deliveries.md) | table | sim | 3 | 11 | não |  |
| [public.webhook_endpoints](tables/public/webhook_endpoints.md) | table | sim | 6 | 9 | não | Destinos de webhook do cliente. O segredo assina o corpo (HMAC-SHA256). |
| [public.webhook_logs](tables/public/webhook_logs.md) | table | sim | 1 | 7 | não |  |
