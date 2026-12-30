# 11 · GLOSSÁRIO, DADOS DE REFERÊNCIA E LACUNAS

> Gerado automaticamente por AI Context Sync v1.3.2 · commit `c480ee6d0a` · branch `main` · 2026-12-17 13:39 UTC
> Não edite à mão — regras humanas vão em `manual/`.

> Tabelas do glossário e schema usado na auditoria código × schema: **banco real, snapshot de 2026-12-17T13:38:08Z**. Detalhe por tabela/função em `docs/contexto/supabase/`.

## Glossário do domínio (entidades do sistema)

| Termo | Significado / valores | Tamanho | Origem |
|---|---|---|---|
| `abc_activities` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `abc_activity_rates` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `abc_cost_pools` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `abc_job_costs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `app_private.runtime_config` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | banco real |
| `archived_jobs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 36 colunas | banco real |
| `audit_log` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | banco real |
| `autonomous_checklist_templates` | A.4.62: checklist de manutenção autônoma por máquina. items = [{id,label,obrigatorio,tipo,unidade,min,max}]. | 9 colunas | banco real |
| `autonomous_maintenance_checks` | A.4.62: uma linha por execução de manutenção autônoma do operador. abnormality_found gera alerta no painel de manutenção. | 13 colunas | banco real |
| `backup_logs` | A.4.15: uma linha por execução de backup-scheduler. Retenção 30 dias (prune no próprio job e no cleanup semanal). storage_path aponta os arquivos <tabela>.json no balde backups. | 7 colunas | banco real |
| `bitrix24_field_mappings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `bitrix24_oauth_states` | _(sem COMMENT ON TABLE — significado não documentado)_ | 2 colunas | banco real |
| `bitrix24_oauth_tokens` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | banco real |
| `bitrix24_sync_history` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `blocked_ips` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | banco real |
| `business_config` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `cadastros_espelho` | Espelho somente leitura de cadastros de outros sistemas. A fonte é Singu V2 (empresas/contatos), Promo Gifts V4 (produtos) e Departamento Pessoal V3 (colaboradores). Não editar aqui: a alteração se faz na origem e volta pelo sync. | 9 colunas | banco real |
| `cadastros_espelho_fontes` | Último lote entregue pelo sistema de origem. O coletor de cada origem (Singu V2, Promo Gifts V4, DP V3) grava aqui; o Fast_Gravacoes_V2 nunca inventa cadastro. | 5 colunas | banco real |
| `chat_messages` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `cron_health_history` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | banco real |
| `cron_p95_daily` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | banco real |
| `csp_violation_reports` | Relatórios de violação de CSP coletados pela edge function csp-report (report-uri). Sem policy de INSERT/UPDATE/DELETE: apenas service role grava; leitura para coordinator/manager/admin. | 15 colunas | banco real |
| `daily_summaries` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `dashboard_layouts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `dashboard_presets` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `document_versions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `edge_health_history` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `efficiency_alert_history` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | banco real |
| `energy_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | banco real |
| `energy_consumption` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | banco real |
| `energy_targets` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | banco real |
| `erp_api_keys` | Chaves de API do ERP (edge function erp-api). Guarda somente o SHA-256 da chave (coluna key_hash); a chave original nunca e persistida. | 7 colunas | banco real |
| `error_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `feature_flags` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `gamification_rewards` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `geo_blocking_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `geo_blocking_rules` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `geo_blocking_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `inventory_items` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | banco real |
| `inventory_movements` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `ip_allowlist` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `job_status_audit` | Etapa 108: trilha DESCONTINUADA (somente leitura). O historico vivo de status e public.job_status_history; audit_log guarda a trilha completa. Linhas antigas preservadas. | 10 colunas | banco real |
| `job_status_history` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | banco real |
| `jobs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 35 colunas | banco real |
| `kpi_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `login_audit` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `login_lockouts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `lot_components` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | banco real |
| `lot_movements` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | banco real |
| `lot_quality_inspections` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | banco real |
| `machine_downtime` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `machine_event_audit` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `machine_health_metrics` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | banco real |
| `machine_predictions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | banco real |
| `machine_setting_profiles` | Biblioteca de configuracoes de maquina do Fast (DD-37): perfil de laser e arquivo de configuracao. | 15 colunas | banco real |
| `machines` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | banco real |
| `maintenance_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `maintenance_checklist_items` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | banco real |
| `maintenance_checklists` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `maintenance_item_responses` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `maintenance_records` | _(sem COMMENT ON TABLE — significado não documentado)_ | 29 colunas | banco real |
| `maintenance_schedules` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | banco real |
| `maintenance_sensor_readings` | Leituras de telemetria por maquina. `source` separa medicao real de simulacao: nunca apresentar source=simulado como leitura de sensor. | 12 colunas | banco real |
| `maintenance_types` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | banco real |
| `materials` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `new_device_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `operator_achievements` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | banco real |
| `operator_goals` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `operator_machines` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `operator_rankings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | banco real |
| `operator_skills` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `operator_status_audit` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `packaging_checklist_items` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `packaging_defects` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | banco real |
| `packaging_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `packaging_sla_overrides` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | banco real |
| `packaging_task_checklist` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `packaging_tasks` | _(sem COMMENT ON TABLE — significado não documentado)_ | 19 colunas | banco real |
| `password_reset_requests` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `pre_production_checklists` | _(sem COMMENT ON TABLE — significado não documentado)_ | 17 colunas | banco real |
| `prediction_history` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `product_categories` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `production_inks` | Biblioteca de tintas do Fast (DD-37). A ficha tecnica aponta para uma tinta daqui. | 9 colunas | banco real |
| `production_losses` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `production_lots` | _(sem COMMENT ON TABLE — significado não documentado)_ | 15 colunas | banco real |
| `profiles` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | banco real |
| `push_notifications` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `push_subscriptions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `qr_scan_history` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `query_telemetry` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | banco real |
| `rate_limit_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `rate_limit_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `report_templates` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `reward_redemptions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | banco real |
| `rls_test_results` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `role_permissions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 9 colunas | banco real |
| `security_events` | Trilha de segurança (BD-12/218). Escrita exclusiva do servidor via edge function security-alert; SELECT conforme policies existentes. | 9 colunas | banco real |
| `shift_checklist_templates` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `shift_handover_checklist` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `shift_handovers` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | banco real |
| `shift_occurrences` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | banco real |
| `shift_pending_tasks` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | banco real |
| `shipments` | _(sem COMMENT ON TABLE — significado não documentado)_ | 18 colunas | banco real |
| `shipping_providers` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `spc_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | banco real |
| `spc_capability_history` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | banco real |
| `spc_control_parameters` | _(sem COMMENT ON TABLE — significado não documentado)_ | 17 colunas | banco real |
| `spc_measurements` | _(sem COMMENT ON TABLE — significado não documentado)_ | 16 colunas | banco real |
| `sync_agendamentos` | Agenda de sincronizacao com sistemas externos; o job real vive no pg_cron. | 9 colunas | banco real |
| `system_metrics` | _(sem COMMENT ON TABLE — significado não documentado)_ | 3 colunas | banco real |
| `technical_conversations` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `technical_documents` | _(sem COMMENT ON TABLE — significado não documentado)_ | 18 colunas | banco real |
| `technical_messages` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `technical_sheet_audit` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `technical_sheet_audit_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | banco real |
| `technical_sheet_checklist_progress` | Progresso do checklist de qualidade da ficha tecnica por usuario (A.12.3). | 4 colunas | banco real |
| `technical_sheet_favorites` | _(sem COMMENT ON TABLE — significado não documentado)_ | 4 colunas | banco real |
| `technical_sheet_materials` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `technical_sheet_steps` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `technical_sheet_tips` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `technical_sheet_versions` | _(sem COMMENT ON TABLE — significado não documentado)_ | 6 colunas | banco real |
| `technical_sheets` | _(sem COMMENT ON TABLE — significado não documentado)_ | 42 colunas | banco real |
| `techniques` | Dicionario de tecnicas de personalizacao. Ids em minusculas sem acento; o Promo Design mapeia o texto livre da OS para estes ids via integration_technique_map. | 9 colunas | banco real |
| `telemetry_traces` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `tpm_execution_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 12 colunas | banco real |
| `tpm_execution_audit_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `tpm_execution_parts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `tpm_execution_supplies` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `tpm_executions` | Cópia congelada da execução de TPM no momento da aprovação (mesmo id de maintenance_records). Escrita só pelo gatilho trg_freeze_tpm_execution_on_approval. | 19 colunas | banco real |
| `tpm_notification_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | banco real |
| `tpm_notification_queue` | _(sem COMMENT ON TABLE — significado não documentado)_ | 15 colunas | banco real |
| `tpm_notification_templates` | _(sem COMMENT ON TABLE — significado não documentado)_ | 10 colunas | banco real |
| `tpm_notification_templates_published` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `tpm_parameter_alerts` | _(sem COMMENT ON TABLE — significado não documentado)_ | 13 colunas | banco real |
| `tpm_severity_configs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 8 colunas | banco real |
| `user_devices` | _(sem COMMENT ON TABLE — significado não documentado)_ | 14 colunas | banco real |
| `user_favorites` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `user_mfa_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `user_notification_settings` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | banco real |
| `user_roles` | _(sem COMMENT ON TABLE — significado não documentado)_ | 5 colunas | banco real |
| `webhook_deliveries` | _(sem COMMENT ON TABLE — significado não documentado)_ | 11 colunas | banco real |
| `webhook_endpoints` | Destinos de webhook do cliente. O segredo assina o corpo (HMAC-SHA256). | 9 colunas | banco real |
| `webhook_logs` | _(sem COMMENT ON TABLE — significado não documentado)_ | 7 colunas | banco real |
| `app_role` (enum) | coordinator, operator, manager, admin |  | banco |
| `sheet_status` (enum) | draft, published, review_needed |  | banco |
| `skill_level` (enum) | basic, advanced, expert |  | banco |
| `ActivityType` (TS) | create \| update \| delete \| view \| login \| logout \| settings \| error \| success \| warning |  | `src/components/activity/activityLogTypes.ts` |
| `CalendarGroupBy` (TS) | machine \| technique |  | `src/components/calendar/types.ts` |
| `OrigemCadastro` (TS) | singu_empresas \| singu_contatos \| promo_produtos \| dp_colaboradores |  | `src/components/integrations/CadastrosEspelhoPanel.tsx` |
| `ViewMode` (TS) | expanded \| compact |  | `src/components/kanban/KanbanFiltersBar.tsx` |
| `SwimlanesMode` (TS) | none \| technique \| machine |  | `src/components/kanban/KanbanFiltersBar.tsx` |
| `CommandCategory` (TS) | navigation \| actions \| settings \| recent \| contextual \| jobs \| search |  | `src/components/navigation/CommandPaletteCommands.tsx` |
| `InsightType` (TS) | success \| warning \| info \| tip |  | `src/components/operators/workforceInsights.ts` |
| `QrPayloadKind` (TS) | operator_badge \| inventory \| lot \| job_id \| job_order \| invalid |  | `src/components/qrcode/qrPayload.ts` |
| `OPCOES_TIMEOUT_SESSAO` (TS) | 15, 30, 60, 120 |  | `src/components/settings/SessionSecurityCard.tsx` |
| `CheckStatus` (TS) | pass \| warn \| fail |  | `src/components/settings/useSystemStatus.ts` |
| `HistoryPeriodPreset` (TS) | today \| 7d \| 30d \| all \| custom |  | `src/features/admin/components/audit/HistoryPeriodFilter.tsx` |
| `ExportFormat` (TS) | csv \| json |  | `src/features/admin/hooks/useDataExport.ts` |
| `ImportColumnType` (TS) | text \| numeric \| integer \| uuid \| date \| timestamp |  | `src/features/admin/hooks/useDataImport.ts` |
| `GeoBlockingMode` (TS) | blocklist \| allowlist |  | `src/features/admin/hooks/useGeoBlocking.ts` |
| `MonitoringWindow` (TS) | 1h \| 24h \| 7d |  | `src/features/admin/hooks/useMonitoringData.ts` |
| `AUDIT_LOG_ENTITY_TYPES` (TS) | 'jobs', 'lot_components', 'lot_quality_inspections', 'packaging_tasks', 'packaging_task_checklist', 'packaging_defects', 'shipments', 'shipping_providers', 'user_role', |  | `src/features/admin/lib/auditEntities.ts` |
| `TomInsight` (TS) | alerta \| ok \| info |  | `src/features/admin/lib/insightsAuditoria.ts` |
| `CAMPOS_CRITICOS` (TS) | 'unit_cost', 'cost', 'price', 'valor', 'custo_unitario', 'preco' |  | `src/features/admin/lib/insightsAuditoria.ts` |
| `BackupFreshnessStatus` (TS) | em_dia \| atrasado \| sem_execucao |  | `src/features/analytics/hooks/useBackupFreshness.ts` |
| `KPIPeriod` (TS) | day \| week \| month \| year \| all |  | `src/features/analytics/hooks/useKPIs.ts` |
| `ConnectionStatus` (TS) | connecting \| connected \| disconnected \| error |  | `src/features/analytics/hooks/useRealtimeConnection.ts` |
| `AuthErrorKind` (TS) | geo-blocked \| ip-blocked \| lockout \| credentials |  | `src/features/auth/services/classificarErroLogin.ts` |
| `AppRole` (TS) | coordinator \| operator \| manager \| admin |  | `src/features/auth/types/auth.types.ts` |
| `InventoryCategory` (TS) | ink \| screen \| solvent \| consumable \| other |  | `src/features/inventory/hooks/useInventory.ts` |
| `INVENTORY_CATEGORIES` (TS) | { value: 'ink', label: 'Tintas' }, { value: 'screen', label: 'Telas' }, { value: 'solvent', label: 'Solventes' }, { value: 'consumable', label: 'Consumíveis' }, { value: 'other', label: 'Outros' }, |  | `src/features/inventory/types/inventory.schema.ts` |
| `ClasseAbc` (TS) | A \| B \| C |  | `src/features/inventory/utils/curvaAbc.ts` |
| `JOBS_TRUNCATION_QUERY_KEY` (TS) | 'jobs-truncation' |  | `src/features/jobs/hooks/useJobsTruncation.ts` |
| `SortField` (TS) | orderNumber \| client \| scheduledDate \| priority \| quantity \| created_at |  | `src/features/jobs/lib/pending-queue.ts` |
| `SortDirection` (TS) | asc \| desc |  | `src/features/jobs/lib/pending-queue.ts` |
| `TipoRelatorioOs` (TS) | job-report \| quality-report |  | `src/features/jobs/lib/relatorioPdf.ts` |
| `KANBAN_COLUMN_STATUSES` (TS) | 'queue', 'ready', 'scheduled', 'production', 'finished', 'paused', 'delayed', 'rework', |  | `src/features/jobs/types/kanbanColumns.ts` |
| `LOT_STATUSES` (TS) | 'active', 'quarantine', 'consumed', 'expired' |  | `src/features/jobs/types/lot.schema.ts` |
| `StatusRegistroAutonomo` (TS) | concluido \| abnormalidade |  | `src/features/maintenance/hooks/useAutonomousMaintenance.ts` |
| `SensorSource` (TS) | manual \| sensor \| simulado |  | `src/features/maintenance/hooks/useSensorReadings.ts` |
| `FonteLeitura` (TS) | manual \| sensor \| simulado |  | `src/features/maintenance/hooks/useTelemetriaMaquinas.ts` |
| `StatusMonitor` (TS) | ok \| atencao \| alerta \| sem-dados |  | `src/features/maintenance/lib/monitoramentoAtivo.ts` |
| `CANAIS_TESTE_TPM` (TS) | 'email', 'whatsapp' |  | `src/features/notifications/hooks/useTpmNotificationTest.ts` |
| `SlaScope` (TS) | client+technique \| client \| technique \| global |  | `src/features/packaging/hooks/resolveEffectiveSlaSettings.ts` |
| `SlaLevel` (TS) | ok \| warning \| overdue |  | `src/features/packaging/hooks/usePackagingSettings.ts` |
| `DELAY_CATEGORIES` (TS) | { value: 'atraso_producao', label: 'Atraso vindo da produção' }, { value: 'fila_manuseio', label: 'Fila no setor de manuseio' }, { value: 'retrabalho', label: 'Retrabalho / defeito' }, { value: 'falta_material', label: 'Falta de material de embalagem' }, { value: 'falta_operador', label: 'Falta de o … |  | `src/features/packaging/types/packaging.schema.ts` |
| `DowntimeType` (TS) | setup \| maintenance \| breakdown \| idle \| other |  | `src/features/production/hooks/useMachineDowntime.ts` |
| `GoalType` (TS) | efficiency \| jobs_completed \| pieces_produced \| loss_rate |  | `src/features/production/hooks/useOperatorGoals.ts` |
| `SkillLevel` (TS) | basic \| advanced \| expert |  | `src/features/production/hooks/useOperatorSkills.ts` |
| `HapticPattern` (TS) | light \| medium \| heavy \| selection \| success \| warning \| error |  | `src/hooks/use-haptic-feedback.tsx` |
| `SwipeDirection` (TS) | left \| right \| up \| down |  | `src/hooks/use-swipe-gesture.tsx` |
| `AvaliacaoResposta` (TS) | up \| down |  | `src/hooks/useTechnicalMessageFeedback.ts` |
| `INK_TYPES` (TS) | 'vinilica_brilhante', 'vinilica_fosca', 'vinilica_metalica', 'epoxi', 'uv', 'hidrocolor', 'plastisol', 'plasicolor', 'colorpaper', |  | `src/hooks/technical-sheets/productionParams.ts` |
| `SQUEEGEE_TYPES` (TS) | 'madeira', 'aluminio' |  | `src/hooks/technical-sheets/productionParams.ts` |
| `SQUEEGEE_EDGES` (TS) | 'reto', 'chanfrado' |  | `src/hooks/technical-sheets/productionParams.ts` |
| `PRODUCTION_INKS_KEY` (TS) | 'production-inks' |  | `src/hooks/technical-sheets/useProductionLibrary.ts` |
| `MACHINE_PROFILES_KEY` (TS) | 'machine-setting-profiles' |  | `src/hooks/technical-sheets/useProductionLibrary.ts` |
| `SheetCatalogKind` (TS) | materials \| product-categories |  | `src/hooks/technical-sheets/useSheetCatalogMutations.ts` |
| `ErroBalanca` (TS) | sem-suporte \| cancelado \| sem-leitura |  | `src/lib/balanca.ts` |
| `CircuitState` (TS) | closed \| open \| half_open |  | `src/lib/circuitBreaker.ts` |
| `EscopoDeDados` (TS) | notifications \| maintenance-alerts-history \| ml-predictions-history \| push-notifications-history \| packaging-overdue |  | `src/lib/crossTabSync.ts` |
| `ErrorSeverity` (TS) | info \| warning \| error \| critical |  | `src/lib/errorHandling.ts` |
| `LogLevel` (TS) | debug \| info \| warn \| error \| critical |  | `src/lib/logger.ts` |
| `StatusItem` (TS) | ok \| nao_ok \| na |  | `src/lib/manutencaoAutonoma.ts` |
| `StatusRegistro` (TS) | concluido \| abnormalidade |  | `src/lib/manutencaoAutonoma.ts` |
| `TipoItem` (TS) | ok_nao_ok \| medida |  | `src/lib/manutencaoAutonoma.ts` |
| `NavBackVia` (TS) | button \| swipe \| hotkey \| breadcrumb \| mobile-header |  | `src/lib/navTelemetry.ts` |
| `OeeComponent` (TS) | availability \| performance \| quality |  | `src/lib/oeeScenario.ts` |
| `SimulationSource` (TS) | bitrix24 \| stripe \| system \| unknown \| iot \| energy |  | `src/lib/simulation.ts` |
| `ReplayResult` (TS) | success \| retry \| conflict |  | `src/lib/offline/offlineQueue.ts` |
| `TransitionPreset` (TS) | fade \| slide \| zoom \| flip \| parallax \| blur-slide \| none |  | `src/lib/transitions/index.ts` |
| `TransitionEase` (TS) | linear \| easeIn \| easeOut \| easeInOut \| spring |  | `src/lib/transitions/index.ts` |
| `NavDirection` (TS) | forward \| backward \| up \| down |  | `src/lib/transitions/index.ts` |
| `RouteRole` (TS) | coordinator \| manager \| operator \| admin |  | `src/routes/routePaths.ts` |
| `JobPriority` (TS) | low \| medium \| high \| urgent |  | `src/types/job.ts` |
| `UserRole` (TS) | coordinator \| operator \| manager |  | `src/types/scheduling.ts` |
| `TechniqueId` (TS) | silk-textile \| silk-vinyl-flat \| silk-vinyl-rotative \| silk-decal \| fiber-laser \| laser-co2 \| laser-uv \| tampo \| hot-stamp \| thermal-press \| sublimation-mug \| decal-oven \| dtf-uv-application \| dtf-textile \| dtf-uv \| cut-media |  | `src/types/scheduling.ts` |
| `ViewMode` (TS) | daily \| weekly \| kanban \| list \| occupancy \| alerts |  | `src/types/scheduling.ts` |
| `AppRole` (TS) | admin \| manager \| coordinator \| operator |  | `supabase/functions/_shared/auth.ts` |
| `Aal` (TS) | aal1 \| aal2 |  | `supabase/functions/_shared/auth.ts` |
| `STATUS_ENCERRADOS` (TS) | "finished", "cancelled" |  | `supabase/functions/_shared/capacidadeProducao.ts` |
| `CheckStatus` (TS) | pass \| warn \| fail |  | `supabase/functions/_shared/checkStatus.ts` |
| `ERP_JOB_STATUS` (TS) | "queue", "ready", "scheduled", "production", "finished", "paused", "cancelled", "delayed", "rework" |  | `supabase/functions/_shared/contracts.ts` |
| `TipoDePeriodo` (TS) | daily \| weekly \| monthly |  | `supabase/functions/_shared/dateBrt.ts` |
| `RegistroAlerta` (TS) | confirmado \| aviso_no_app \| nada |  | `supabase/functions/_shared/emailDelivery.ts` |
| `LogLevel` (TS) | debug \| info \| warn \| error |  | `supabase/functions/_shared/logger.ts` |
| `RateGuardBucket` (TS) | memory-global \| memory-ip \| per-ip \| global |  | `supabase/functions/_shared/publicRateGuard.ts` |
| `SeveridadeDeConsulta` (TS) | normal \| slow \| very_slow \| error |  | `supabase/functions/_shared/queryTelemetryRules.ts` |
| `STATUS_DE_JOB` (TS) | "queue", "ready", "scheduled", "production", "finished", "cancelled" |  | `supabase/functions/bitrix24-sync/schemas.ts` |
| `TipoRelatorio` (TS) | daily \| weekly \| monthly \| custom |  | `supabase/functions/send-email-report/relatorio.ts` |
| `SeveridadeTpm` (TS) | overdue \| warning \| info |  | `supabase/functions/tpm-notifications/agendamento.ts` |

## Dados de referência (seed — planos, categorias, perfis fixos)

| Tabela | Colunas | Valores | Origem |
|---|---|---|---|
| `business_config` | `key, value, description` | `('price_per_piece', '2.5', 'Preço médio por peça usado no estimatedRevenue dos KPIs') ON CONFLICT (key) DO NOTHING` | `supabase/migrations/20261001143300_seed_price_per_piece.sql` |
| `techniques` | `id, name, short_name, color, setup_time` | `('silk-textile', 'Silk Têxtil', 'SLK-T', '#10B981', 20), ('silk-vinyl-flat', 'Silk Vinílico/UV Plano', 'SLK-VP', '#F59E0B', 20), ('silk-vinyl-rotative', 'Silk Vinílico/UV Rotativo', 'SLK-VR', '#EF4444', 20), ('silk-decal', 'Silk Decalque', 'SLK-D', '#8B5CF6', 20), ('fiber-laser', 'Fiber Laser', 'F-LAS', '#06B6D4', 5), ('laser-co2', 'Laser CO2', 'CO2', '#EC4899', 5), ('laser-uv', 'Laser UV', 'UV', …` | `supabase/migrations/20261206213000_tecnicas_do_seed_ausentes_em_producao.sql` |
| `techniques` | `id, name, short_name, color, setup_time` | `('serigrafia', 'Serigrafia', 'SER', '#3b82f6', 15), ('sublimacao', 'Sublimação', 'SUB', '#a855f7', 12), ('tampografia','Tampografia', 'TAM', '#f97316', 10), ('flexo', 'Flexografia', 'FLX', '#22c55e', 18), ('laser', 'Gravação Laser', 'LSR', '#ef4444', 8), ('uv', 'UV DTF', 'UV', '#eab308', 12), ('dtf', 'DTF', 'DTF', '#06b6d4', 10), ('bordado', 'Bordado', 'BRD', '#ec4899', 20) ON CONFLICT (id) DO UPD …` | `supabase/seed.sql` |
| `business_config` | `key, value, description` | `('general_settings', '{"app_name":"FAST GRAVAÇÕES","timezone":"America/Sao_Paulo","locale":"pt-BR","default_period_days":30,"currency":"BRL"}'::jsonb, 'General application settings'), ('shift_settings', '{"shifts":[{"name":"Manhã","start":"07:00","end":"15:00"},{"name":"Tarde","start":"15:00","end":"23:00"},{"name":"Noite","start":"23:00","end":"07:00"}],"default_shift":"Manhã"}'::jsonb, 'Producti …` | `supabase/seed.sql` |
| `jobs` | `id, order_number, client, product, quantity, technique_id, machine_id, scheduled_date, start_time, end_time, estimated_duration, status, priority, gravure_color, actual_start_time, actual_end_time, lost_pieces, notes, created_at, updated_at` | `('a1111111-1111-1111-1111-000000000001'::uuid, 'PED-2026-0741', 'Adidas Brasil', 'Camiseta Dry Fit', 500, 'serigrafia', v_ser1, v_today - 25, '09:00', '13:30', 195, 'finished', 'high', 'Branco 1 cor', v_today - 25, v_today - 25 + interval '4 hours 30 minutes', 12, NULL, now() - interval '25 days', now() - interval '25 days'), ('a1111111-1111-1111-1111-000000000002'::uuid, 'PED-2026-0742', 'Nike Br …` | `supabase/seed.sql` |
| `job_status_history` | `job_id, previous_status, new_status, changed_by, created_at` | `('a1111111-1111-1111-1111-000000000001'::uuid, 'queue', 'scheduled', NULL, now() - interval '26 days'), ('a1111111-1111-1111-1111-000000000001'::uuid, 'scheduled','production',NULL, now() - interval '25 days'), ('a1111111-1111-1111-1111-000000000001'::uuid, 'production','finished', NULL, now() - interval '25 days' + interval '4 hours 30 minutes'), ('a1111111-1111-1111-1111-000000000002'::uuid, 'qu …` | `supabase/seed.sql` |
| `machine_event_audit` | `machine_id, event_type, old_value, new_value, performed_by, performed_at` | `(v_ser1, 'activation', 'false', 'true', NULL, now() - interval '7 days'), (v_ser1, 'status_change','idle', 'running',NULL, now() - interval '25 days'), (v_ser1, 'status_change','running','idle', NULL, now() - interval '25 days' + interval '4 hours 30 minutes'), (v_sub1, 'activation', 'false', 'true', NULL, now() - interval '6 days'), (v_lsr1, 'activation', 'false', 'true', NULL, now() - interval ' …` | `supabase/seed.sql` |
| `inventory_items` | `id, name, category, current_stock, unit, min_stock_level, location, specification` | `('b0000001-0000-0000-0000-000000000001'::uuid, 'Tinta Serigráfica Branca Premium', 'ink', 8.5, 'kg', 5, 'Almoxarifado A', 'PVC Branco 150 mesh'), ('b0000001-0000-0000-0000-000000000002'::uuid, 'Tinta Serigráfica Azul Cyan', 'ink', 12.2, 'kg', 5, 'Almoxarifado A', 'PVC Azul Cyan 150 mesh'), ('b0000001-0000-0000-0000-000000000003'::uuid, 'Tinta Sublimação Full Color', 'ink', 3.8, 'l', 5, 'Almoxarifa …` | `supabase/seed.sql` |
| `inventory_movements` | `item_id, user_id, type, quantity, reason, job_id, created_at` | `('b0000001-0000-0000-0000-000000000001'::uuid, NULL, 'IN', 10.0, 'Compra mensal', NULL, now() - interval '20 days'), ('b0000001-0000-0000-0000-000000000002'::uuid, NULL, 'IN', 15.0, 'Reposição estoque', NULL, now() - interval '18 days'), ('b0000001-0000-0000-0000-000000000003'::uuid, NULL, 'OUT', 2.5, 'Pedido PED-2026-0742', 'a1111111-1111-1111-1111-000000000002'::uuid, now() - interval '22 days') …` | `supabase/seed.sql` |
| `energy_consumption` | `machine_id, recorded_at, consumption_kwh, power_factor, voltage, current_amps, peak_demand_kw, cost_per_kwh, reading_type` | `(v_ser1, now() - interval '30 days', 12.5, 0.92, 220, 8.2, 3.2, 0.85, 'automatic'), (v_ser1, now() - interval '25 days', 18.7, 0.93, 220, 10.5, 4.1, 0.85, 'automatic'), (v_ser1, now() - interval '20 days', 22.1, 0.94, 220, 12.1, 4.8, 0.85, 'automatic'), (v_ser1, now() - interval '15 days', 16.4, 0.92, 220, 9.8, 3.6, 0.85, 'automatic'), (v_ser1, now() - interval '10 days', 24.8, 0.95, 220, 13.4, 5. …` | `supabase/seed.sql` |

## Auditoria de consistência (código × schema) — trate como NÃO VERIFICADO

> `status`: inclui estados só de UI/realtime (ex.: `uploading`, `SUBSCRIBED`) que nunca vão ao banco — confira o arquivo antes de concluir que falta valor no enum.

| Tipo | Problema | Onde |
|---|---|---|
| status | valor `producing` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/dashboard/LiveMachineStatusPanel.tsx` |
| status | valor `upcoming` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/design-system/hooks/MaintenanceOperatorDemos.tsx`<br>`escreve:src/components/design-system/hooks/MaintenanceOperatorDemos.tsx` |
| status | valor `Pago` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/design-system/sections/tables/InteractiveTables.tsx`<br>`escreve:src/components/design-system/sections/tables/BasicAndStripedTables.tsx`<br>`escreve:src/components/design-system/sections/tables/InteractiveTables.tsx` |
| status | valor `Pendente` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/design-system/sections/tables/InteractiveTables.tsx`<br>`escreve:src/components/design-system/sections/tables/BasicAndStripedTables.tsx`<br>`escreve:src/components/design-system/sections/tables/InteractiveTables.tsx` |
| status | valor `Cancelado` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/components/design-system/sections/tables/BasicAndStripedTables.tsx`<br>`escreve:src/components/design-system/sections/tables/InteractiveTables.tsx` |
| status | valor `reprovada` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/jobs/FirstPieceApprovalTab.tsx` |
| status | valor `good` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/components/operator/ProductionTimer.tsx` |
| status | valor `verified` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/settings/TwoFactorSetup.tsx`<br>`compara:src/features/admin/components/security/MFASettings.tsx`<br>`compara:src/features/auth/hooks/useAuthenticatorAssuranceLevel.ts`<br>`compara:src/features/auth/hooks/useMFA.ts` |
| status | valor `healthy` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/components/settings/useSystemStatus.ts` |
| status | valor `blocked` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/traceability/TraceabilityStatsCards.tsx` |
| status | valor `Equilibrado` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/features/analytics/components/bi/FuturisticBI.tsx` |
| status | valor `string` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/features/analytics/hooks/useBottleneckPrediction.ts`<br>`compara:src/features/analytics/hooks/useKPIs.ts`<br>`compara:src/features/analytics/hooks/useLoadBalancing.ts`<br>`compara:src/features/jobs/hooks/useSmartSequencing.ts` |
| status | valor `fulfilled` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/features/auth/components/AuthProvider.tsx`<br>`compara:src/hooks/abc/useABCMutations.ts`<br>`compara:supabase/functions/send-email-report/index.ts` |
| status | valor `aprovada` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/features/jobs/hooks/useFirstPieceApproval.ts` |
| status | valor `Status` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/features/maintenance/components/ExecutionAuditTrail.tsx`<br>`escreve:src/features/maintenance/components/ExecutionRecordView.tsx` |
| status | valor `correction_requested` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/features/maintenance/components/ExecutionDetailsModal.tsx`<br>`compara:src/features/maintenance/components/ExecutionRecordView.tsx`<br>`compara:src/features/maintenance/components/TPMExecutionHistory.tsx`<br>`compara:src/pages/TPMDashboard.tsx` |
| status | valor `processing` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/features/maintenance/components/TPMNotificationQueue.tsx` |
| status | valor `failed` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/features/maintenance/components/TPMNotificationQueue.tsx`<br>`escreve:supabase/functions/check-login-lockout/index.ts`<br>`escreve:supabase/functions/tpm-notifications/index.ts` |
| status | valor `sent` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/features/maintenance/components/TPMNotificationQueue.tsx`<br>`escreve:supabase/functions/cron-alert-email/index.ts`<br>`escreve:supabase/functions/send-email-report/index.ts`<br>`escreve:supabase/functions/tpm-notifications/queueProcessor.ts` |
| status | valor `read` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/features/notifications/hooks/useNotifications.ts`<br>`escreve:src/features/notifications/hooks/useNotifications.ts`<br>`filtra:src/features/notifications/hooks/useNotifications.ts` |
| status | valor `unread` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/features/notifications/hooks/useNotifications.ts` |
| status | valor `CONNECTING` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:src/lib/realtimeChannel.ts` |
| status | valor `SUBSCRIBED` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/pages/NotificationsPage.tsx` |
| status | valor `inactive` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:src/pages/OperatorsPage.tsx` |
| status | valor `duplicate` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/_shared/zapp-send.ts` |
| status | valor `blocked_ip` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/check-login-lockout/index.ts` |
| status | valor `degraded` para `status` usado no código não existe em nenhum enum do banco/TS | `compara:supabase/functions/health-monitor/persistencia.ts` |
| status | valor `sending` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/send-push-notification/index.ts`<br>`filtra:supabase/functions/send-push-notification/index.ts` |
| status | valor `no_subscription` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/send-push-notification/index.ts` |
| status | valor `logged_only` para `status` usado no código não existe em nenhum enum do banco/TS | `escreve:supabase/functions/webhook-handler/index.ts` |
| status | valor `loading` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| status | valor `retrying` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/design-system/hooks/PredictionHooksDemos.tsx` |
| status | valor `suspended` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/components/layout/QuickFavoritesBar.tsx`<br>`compara:src/features/notifications/hooks/useNotificationSounds.ts`<br>`compara:src/lib/soundFeedback.ts` |
| status | valor `installed` para `state` usado no código não existe em nenhum enum do banco/TS | `compara:src/hooks/useServiceWorkerUpdate.ts` |
| status | valor `failed` para `login_status` usado no código não existe em nenhum enum do banco/TS | `filtra:src/features/admin/hooks/useMonitoringData.ts` |
| coluna | coluna `email` usada no código não existe no schema de `profiles` |  |
| tabela | tabela `backups` usada no código não existe no banco real (snapshot) | `supabase/functions/backup-scheduler/index.ts` |
| tabela | tabela `first_piece_approvals` usada no código não existe no banco real (snapshot) | `src/features/jobs/hooks/useFirstPieceApproval.ts` |
| tabela | tabela `technical_message_feedback` usada no código não existe no banco real (snapshot) | `src/hooks/useTechnicalMessageFeedback.ts` |
| rls | `profiles`: front faz DELETE mas nenhuma política RLS permite DELETE → vai falhar/retornar vazio para usuários | `supabase/migrations/20261205130000_165_desativar_usuario_de_verdade.sql`<br>`supabase/migrations/20261205143000_165_desativar_usuario_de_verdade.sql` |
| rls | `spc_measurements`: front faz DELETE mas nenhuma política RLS permite DELETE → vai falhar/retornar vazio para usuários | `src/features/analytics/hooks/useSPC.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/features/admin/hooks/useDataExport.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/features/admin/hooks/useDataImport.ts` |
| dinâmico | 2 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/useBulkActions.ts` |
| dinâmico | 3 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/technical-sheets/useChecklistProgress.ts` |
| dinâmico | 3 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/hooks/technical-sheets/useProductionLibrary.ts` |
| dinâmico | 2 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/lib/storage.ts` |
| dinâmico | 2 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `src/pages/ReportBuilderPage.tsx` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/backup-scheduler/index.ts` |
| dinâmico | 1 chamada(s) `.from(variável)` — tabela só conhecida em runtime | `supabase/functions/excel-export/index.ts` |

## Lacunas — o que este contexto NÃO consegue responder (perguntas para o dono do negócio)

- `archived_jobs.shipping_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `bitrix24_oauth_states.state` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `cron_health_history.last_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `job_status_audit.old_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `job_status_audit.new_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `job_status_history.previous_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `job_status_history.new_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `jobs.shipping_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `login_audit.login_status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `maintenance_records.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `production_lots.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `push_notifications.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `reward_redemptions.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `technical_sheet_steps.step_number` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `telemetry_traces.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `tpm_executions.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- `tpm_notification_queue.status` é uma coluna de status sem enum/CHECK — os valores válidos e as transições permitidas não estão no banco.
- 126/143 tabelas sem `COMMENT ON TABLE` — o significado de negócio não está no schema: `abc_activities`, `abc_activity_rates`, `abc_cost_pools`, `abc_job_costs`, `app_private.runtime_config`, `archived_jobs`, `audit_log`, `bitrix24_field_mappings`, `bitrix24_oauth_states`, `bitrix24_oauth_tokens`, `bitrix24_sync_history`, `blocked_ips` …
- Há tabelas usadas no código que não existem no banco real (snapshot) — a chamada falha em produção ou a tabela ainda não foi criada.

## Regras manuais presentes

- `manual/regras-implementadas-2026-11.md`
