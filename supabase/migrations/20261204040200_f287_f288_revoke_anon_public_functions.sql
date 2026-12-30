-- Etapas 287 e 288 (BD-11) — tirar do visitante anônimo o EXECUTE das funções
-- de `public` que não são endpoint para quem está fora do sistema.
--
-- `lints.md` acusa o privilégio; `functions.md` mostra 62 funções com
-- `anon, authenticated, service_role`. A lista abaixo é derivada do snapshot e
-- exclui o que o aplicativo REALMENTE chama: as consultas que o app usa como
-- sessão (verify_audit_chain, snapshot_cron_health) e o rastreio público
-- (get_public_tracking) — este último precisa continuar acessível a anon.
--
-- Por que REVOKE de anon *e* de PUBLIC: o Postgres concede EXECUTE a PUBLIC por
-- padrão em toda função nova, e `has_function_privilege('anon', ...)` continua
-- verdadeiro mesmo depois de revogar de anon, por causa dessa concessão herdada.
-- Revogar só de anon não muda nada na prática.
--
-- Não mexe em `authenticated` nem em `service_role` (o app usa RPC como
-- `apply_job_sequence`, `assign_packaging_task`, etc. já logado). Triggers
-- continuam disparando: trigger executa com o privilégio da tabela, não do
-- chamador.
--
-- Idempotente: REVOKE de privilégio já inexistente não dá erro.
DO $$
DECLARE
  v_n int := 0;
  v_sig text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    RAISE NOTICE 'papel anon ausente — nada a revogar neste ambiente';
    RETURN;
  END IF;

  FOR v_sig IN
    SELECT p.oid::regprocedure::text
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND has_function_privilege('anon', p.oid, 'EXECUTE')
      AND p.proname IN (SELECT fn FROM (VALUES
      ('archive_finished_jobs'),
      ('audit_job_changes'),
      ('audit_job_status_change'),
      ('audit_log_immutable'),
      ('audit_logistics_changes'),
      ('audit_machine_changes'),
      ('audit_profile_change'),
      ('audit_technical_sheet_changes'),
      ('audit_tpm_execution_changes'),
      ('audit_trigger_func'),
      ('auto_reassign_stale_packaging_tasks'),
      ('calculate_audit_hash'),
      ('calculate_days_of_supply'),
      ('check_job_overlap'),
      ('check_tpm_schedules_notifications'),
      ('compute_audit_hash'),
      ('count_active_operators_since'),
      ('count_running_machines'),
      ('create_operator'),
      ('create_technical_sheet_version'),
      ('cron_expected_interval_minutes'),
      ('enforce_packaging_checklist_before_ship'),
      ('exec_sql'),
      ('get_cron_health'),
      ('get_packaging_leaderboard'),
      ('get_packaging_manifest'),
      ('get_system_status_summary'),
      ('handle_maintenance_correction_notification'),
      ('handle_new_user'),
      ('handle_parameter_alert_notification'),
      ('handle_tpm_updated_at'),
      ('has_role'),
      ('increment_job_lost_pieces'),
      ('increment_technical_sheet_version'),
      ('insert_csp_report_dedup'),
      ('list_login_lockouts'),
      ('log_job_status_change'),
      ('log_role_changes'),
      ('log_security_violation'),
      ('log_technical_sheet_change'),
      ('notify_loss_risk'),
      ('notify_packaging_defect_critical'),
      ('notify_packaging_task_created'),
      ('notify_tpm_email'),
      ('on_job_cancelled_hold_packaging'),
      ('on_job_finished_create_packaging_task'),
      ('on_packaging_defect_create_rework_job'),
      ('on_packaging_ready_create_shipment'),
      ('packaging_task_sla_status'),
      ('preventdefault_hold_shipment_update'),
      ('process_audit_log_hashing'),
      ('process_tpm_notifications_cron'),
      ('production_losses_aplicar_contador'),
      ('purge_old_logs'),
      ('rate_limit_check_and_record'),
      ('rate_limit_check_and_record_pair'),
      ('refresh_machine_health_metrics'),
      ('refresh_operator_rankings'),
      ('release_login_lockout'),
      ('resolve_kpi_alert'),
      ('rollback_inventory_stock'),
      ('rollup_cron_p95_daily'),
      ('save_tpm_checklist_snapshot'),
      ('security_events_limita_severidade_do_cliente'),
      ('trigger_auto_promotion'),
      ('trigger_send_tpm_email'),
      ('update_inventory_stock'),
      ('update_updated_at_column'),
      ('validate_inventory_stock'),
      ('validate_job_cancel_reason'),
      ('validate_job_delete_allowed'),
      ('validate_job_rework_depth'),
      ('validate_packaging_loss_reason'),
      ('validate_stock_before_movement')
      ) AS t(fn))
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon', v_sig);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', v_sig);
    v_n := v_n + 1;
  END LOOP;

  RAISE NOTICE '%', format('etapas 287/288: EXECUTE de anon/PUBLIC revogado em %s sobrecargas', v_n);
END $$;
