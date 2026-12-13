-- Auto-generated FK indexes (idempotent)
CREATE INDEX IF NOT EXISTS idx_abc_activities_technique_id ON public.abc_activities(technique_id);
CREATE INDEX IF NOT EXISTS idx_abc_activity_rates_cost_pool_id ON public.abc_activity_rates(cost_pool_id);
CREATE INDEX IF NOT EXISTS idx_abc_job_costs_activity_id ON public.abc_job_costs(activity_id);
CREATE INDEX IF NOT EXISTS idx_abc_job_costs_cost_pool_id ON public.abc_job_costs(cost_pool_id);
CREATE INDEX IF NOT EXISTS idx_abc_job_costs_job_id ON public.abc_job_costs(job_id);
CREATE INDEX IF NOT EXISTS idx_blocked_ips_blocked_by ON public.blocked_ips(blocked_by);
CREATE INDEX IF NOT EXISTS idx_blocked_ips_unblocked_by ON public.blocked_ips(unblocked_by);
CREATE INDEX IF NOT EXISTS idx_document_versions_document_id ON public.document_versions(document_id);
CREATE INDEX IF NOT EXISTS idx_efficiency_alert_history_machine_id ON public.efficiency_alert_history(machine_id);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user_id ON public.email_verification_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_energy_targets_machine_id ON public.energy_targets(machine_id);
-- geo_blocking_* nunca teve migration de criação (tabelas manuais em prod) —
-- num rebuild do zero elas não existem neste ponto, então os índices ficam
-- guardados; a migration 20261001143000 recria tabelas + índices.
DO $$
BEGIN
  IF to_regclass('public.geo_blocking_rules') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_geo_blocking_rules_created_by ON public.geo_blocking_rules(created_by)';
  END IF;
  IF to_regclass('public.geo_blocking_settings') IS NOT NULL THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_geo_blocking_settings_updated_by ON public.geo_blocking_settings(updated_by)';
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_inventory_movements_item_id ON public.inventory_movements(item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_job_id ON public.inventory_movements(job_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_user_id ON public.inventory_movements(user_id);
-- jobs.product_category_id nao existe na cadeia versionada antes desta
-- migration; a guarda mantem o indice onde a coluna existe (producao legada) e
-- evita abortar em banco limpo. O indice e criado tambem em
-- 20261212120000_cadeia_migrations_colunas_ausentes.sql, depois da coluna.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = 'public' AND table_name = 'jobs'
                AND column_name = 'product_category_id') THEN
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_jobs_product_category_id ON public.jobs(product_category_id)';
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_jobs_shipment_id ON public.jobs(shipment_id);
CREATE INDEX IF NOT EXISTS idx_lot_components_component_lot_id ON public.lot_components(component_lot_id);
CREATE INDEX IF NOT EXISTS idx_lot_components_lot_id ON public.lot_components(lot_id);
CREATE INDEX IF NOT EXISTS idx_lot_components_material_id ON public.lot_components(material_id);
CREATE INDEX IF NOT EXISTS idx_lot_movements_job_id ON public.lot_movements(job_id);
CREATE INDEX IF NOT EXISTS idx_lot_movements_lot_id ON public.lot_movements(lot_id);
CREATE INDEX IF NOT EXISTS idx_lot_quality_inspections_lot_id ON public.lot_quality_inspections(lot_id);
CREATE INDEX IF NOT EXISTS idx_machine_predictions_machine_id ON public.machine_predictions(machine_id);
CREATE INDEX IF NOT EXISTS idx_machines_technique_id ON public.machines(technique_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_alerts_machine_id ON public.maintenance_alerts(machine_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_alerts_schedule_id ON public.maintenance_alerts(schedule_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_checklist_items_checklist_id ON public.maintenance_checklist_items(checklist_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_checklists_maintenance_type_id ON public.maintenance_checklists(maintenance_type_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_item_responses_checklist_item_id ON public.maintenance_item_responses(checklist_item_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_item_responses_record_id ON public.maintenance_item_responses(record_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_records_approver_id ON public.maintenance_records(approver_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_records_machine_id ON public.maintenance_records(machine_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_records_maintenance_type_id ON public.maintenance_records(maintenance_type_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_records_override_by ON public.maintenance_records(override_by);
CREATE INDEX IF NOT EXISTS idx_maintenance_records_schedule_id ON public.maintenance_records(schedule_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_records_technical_sheet_id ON public.maintenance_records(technical_sheet_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_schedules_machine_id ON public.maintenance_schedules(machine_id);
CREATE INDEX IF NOT EXISTS idx_maintenance_schedules_maintenance_type_id ON public.maintenance_schedules(maintenance_type_id);
CREATE INDEX IF NOT EXISTS idx_new_device_alerts_device_id ON public.new_device_alerts(device_id);
CREATE INDEX IF NOT EXISTS idx_operator_machines_assigned_by ON public.operator_machines(assigned_by);
CREATE INDEX IF NOT EXISTS idx_operator_machines_machine_id ON public.operator_machines(machine_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_requests_reviewed_by ON public.password_reset_requests(reviewed_by);
CREATE INDEX IF NOT EXISTS idx_pre_production_checklists_job_id ON public.pre_production_checklists(job_id);
CREATE INDEX IF NOT EXISTS idx_prediction_history_machine_id ON public.prediction_history(machine_id);
CREATE INDEX IF NOT EXISTS idx_prediction_history_prediction_id ON public.prediction_history(prediction_id);
CREATE INDEX IF NOT EXISTS idx_production_lots_job_id ON public.production_lots(job_id);
CREATE INDEX IF NOT EXISTS idx_push_notifications_user_id ON public.push_notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_rate_limit_logs_user_id ON public.rate_limit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_rate_limit_settings_created_by ON public.rate_limit_settings(created_by);
CREATE INDEX IF NOT EXISTS idx_role_permissions_created_by ON public.role_permissions(created_by);
CREATE INDEX IF NOT EXISTS idx_shift_checklist_templates_machine_id ON public.shift_checklist_templates(machine_id);
CREATE INDEX IF NOT EXISTS idx_shift_handover_checklist_handover_id ON public.shift_handover_checklist(handover_id);
CREATE INDEX IF NOT EXISTS idx_shift_handovers_machine_id ON public.shift_handovers(machine_id);
CREATE INDEX IF NOT EXISTS idx_shift_occurrences_handover_id ON public.shift_occurrences(handover_id);
CREATE INDEX IF NOT EXISTS idx_shift_occurrences_job_id ON public.shift_occurrences(job_id);
CREATE INDEX IF NOT EXISTS idx_shift_occurrences_machine_id ON public.shift_occurrences(machine_id);
CREATE INDEX IF NOT EXISTS idx_shift_pending_tasks_handover_id ON public.shift_pending_tasks(handover_id);
CREATE INDEX IF NOT EXISTS idx_shift_pending_tasks_job_id ON public.shift_pending_tasks(job_id);
CREATE INDEX IF NOT EXISTS idx_shift_pending_tasks_machine_id ON public.shift_pending_tasks(machine_id);
CREATE INDEX IF NOT EXISTS idx_spc_alerts_measurement_id ON public.spc_alerts(measurement_id);
CREATE INDEX IF NOT EXISTS idx_spc_alerts_parameter_id ON public.spc_alerts(parameter_id);
CREATE INDEX IF NOT EXISTS idx_spc_capability_history_parameter_id ON public.spc_capability_history(parameter_id);
CREATE INDEX IF NOT EXISTS idx_spc_control_parameters_machine_id ON public.spc_control_parameters(machine_id);
CREATE INDEX IF NOT EXISTS idx_spc_measurements_job_id ON public.spc_measurements(job_id);
CREATE INDEX IF NOT EXISTS idx_spc_measurements_lot_id ON public.spc_measurements(lot_id);
CREATE INDEX IF NOT EXISTS idx_spc_measurements_parameter_id ON public.spc_measurements(parameter_id);
CREATE INDEX IF NOT EXISTS idx_technical_documents_technical_sheet_id ON public.technical_documents(technical_sheet_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheet_audit_technical_sheet_id ON public.technical_sheet_audit(technical_sheet_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheet_audit_user_id ON public.technical_sheet_audit(user_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheet_audit_logs_technical_sheet_id ON public.technical_sheet_audit_logs(technical_sheet_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheet_audit_logs_user_id ON public.technical_sheet_audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheet_favorites_technical_sheet_id ON public.technical_sheet_favorites(technical_sheet_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheet_materials_inventory_item_id ON public.technical_sheet_materials(inventory_item_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheet_materials_technical_sheet_id ON public.technical_sheet_materials(technical_sheet_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheet_steps_technical_sheet_id ON public.technical_sheet_steps(technical_sheet_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheet_tips_technical_sheet_id ON public.technical_sheet_tips(technical_sheet_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheets_created_by ON public.technical_sheets(created_by);
CREATE INDEX IF NOT EXISTS idx_technical_sheets_material_id ON public.technical_sheets(material_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheets_product_category_id ON public.technical_sheets(product_category_id);
CREATE INDEX IF NOT EXISTS idx_technical_sheets_recommended_machine_id ON public.technical_sheets(recommended_machine_id);