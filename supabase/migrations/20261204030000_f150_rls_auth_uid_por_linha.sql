-- Etapa 150 — BD-20: tira a reavaliação por linha das 75 policies de `public`
-- que ainda chamam `auth.uid()` / `auth.jwt()` diretamente.
--
-- Problema: `auth.uid()` e `auth.jwt()` chamados sem subconsulta dentro de
-- USING / WITH CHECK são avaliados uma vez POR LINHA examinada. Em listagem
-- grande isso custa uma chamada de função por linha e, no caso de
-- `user_roles` (a tabela mais varrida do banco, ~31 milhões de seq scans na
-- coleta), piora também o plano, porque o planner não conhece o valor antes do
-- scan. A lista vem de `origin/contexto:docs/contexto/supabase/lints.md`
-- (`policy_auth_fn_not_wrapped`): 81 ocorrências, 75 em `public` (as 6 de
-- `storage.objects` ficam para a etapa 188).
--
-- Correção: mesma forma da migration de referência
-- `20260620000001_optimize_rls_select_auth_uid.sql` — envolver a chamada em
-- `(select auth.uid())` / `(select auth.jwt())`, que o Postgres resolve uma vez
-- por query. Troca textual: nenhuma mudança de lógica, nome, comando, role ou
-- restrictividade.
--
-- Recusa consciente (fail-closed): se, depois da troca, a definição ainda
-- contiver `auth.uid()`/`auth.jwt()` sem subconsulta, a policy NÃO é tocada
-- (aviso registrado). Acontece quando a definição viva divergiu do snapshot que
-- gerou a lista — melhor deixar como está do que reescrever com texto que não
-- é o do banco.
--
-- Idempotente: ALTER POLICY (não DROP + CREATE); segunda execução não encontra
-- nada para trocar.

DO $$
DECLARE
  v_item record;
  v_q text;
  v_using text;
  v_check text;
  v_qtem boolean;
  v_novo_using text;
  v_novo_check text;
  v_cmd text;
  v_alterado int := 0;
  v_ausente int := 0;
  v_recusada int := 0;
BEGIN
  FOR v_item IN
    SELECT * FROM (VALUES
    ('archived_jobs', 'Managers and admins can read archived jobs'),
    ('backup_logs', 'Managers and admins can read backup logs'),
    ('bitrix24_sync_history', 'Elevated can insert sync records'),
    ('bitrix24_sync_history', 'Elevated can update sync records'),
    ('business_config', 'Gestores podem inserir configs'),
    ('cron_health_history', 'Coordenadores e gestores leem historico de cron'),
    ('cron_p95_daily', 'Coordenadores e gestores leem tendencia p95'),
    ('csp_violation_reports', 'Coordinators and managers can view csp reports'),
    ('edge_health_history', 'Coordinators and managers can view edge health'),
    ('efficiency_alert_history', 'Elevated can insert efficiency alerts'),
    ('efficiency_alert_history', 'Elevated can update efficiency alerts'),
    ('energy_alerts', 'Active roles can create energy alerts'),
    ('energy_alerts', 'Active roles can delete energy alerts'),
    ('energy_alerts', 'Active roles can update energy alerts'),
    ('energy_consumption', 'Coordinators can create energy consumption'),
    ('energy_consumption', 'Coordinators can delete energy consumption'),
    ('energy_consumption', 'Coordinators can update energy consumption'),
    ('energy_targets', 'Coordinators can create energy targets'),
    ('energy_targets', 'Coordinators can delete energy targets'),
    ('energy_targets', 'Coordinators can update energy targets'),
    ('erp_api_keys', 'Managers and admins can manage API keys'),
    ('geo_blocking_logs', 'Users can insert own log entries'),
    ('geo_blocking_rules', 'Coordinators and managers can manage geo rules'),
    ('geo_blocking_settings', 'Coordinators and managers can manage geo settings'),
    ('inventory_items', 'Inventory items managed by managers/coordinators'),
    ('login_audit', 'Users can insert own log entries'),
    ('machine_health_metrics', 'Only coordinators can manage health metrics'),
    ('machine_predictions', 'Only coordinators can manage predictions'),
    ('maintenance_alerts', 'Elevated can insert maintenance alerts'),
    ('maintenance_alerts', 'Elevated can update maintenance alerts'),
    ('maintenance_records', 'Owner or elevated can update maintenance records'),
    ('maintenance_schedules', 'Admins can manage maintenance schedules'),
    ('maintenance_schedules', 'Managers can manage maintenance schedules'),
    ('packaging_checklist_items', 'checklist_items_manage'),
    ('packaging_defects', 'Authorized defect management'),
    ('packaging_defects', 'Operators insert defects on their tasks'),
    ('packaging_defects', 'Operators view defects of accessible tasks'),
    ('packaging_defects', 'Staff manage all defects'),
    ('packaging_settings', 'Staff manage settings'),
    ('packaging_sla_overrides', 'packaging_sla_overrides_delete_coord'),
    ('packaging_sla_overrides', 'packaging_sla_overrides_insert_coord'),
    ('packaging_sla_overrides', 'packaging_sla_overrides_update_coord'),
    ('packaging_task_checklist', 'pkg_task_checklist_write'),
    ('packaging_tasks', 'Operators update their own packaging tasks'),
    ('packaging_tasks', 'Operators view unassigned or own packaging tasks'),
    ('packaging_tasks', 'Staff manage all packaging tasks'),
    ('password_reset_requests', 'Coordinators and managers can update requests'),
    ('profiles', 'Staff can view all profiles'),
    ('push_notifications', 'Users can insert own notifications'),
    ('query_telemetry', 'Users can insert own log entries'),
    ('rate_limit_logs', 'Users can insert own log entries'),
    ('security_events', 'Users can insert own log entries'),
    ('shift_occurrences', 'Elevated can delete occurrences'),
    ('shift_occurrences', 'Handover participants can insert occurrences'),
    ('shift_occurrences', 'Handover participants can update occurrences'),
    ('shift_pending_tasks', 'Elevated can delete tasks'),
    ('shift_pending_tasks', 'Handover participants can insert tasks'),
    ('shift_pending_tasks', 'Handover participants can update tasks'),
    ('shipments', 'Coordinators and above can manage shipments'),
    ('shipping_providers', 'Managers and admins can manage shipping providers'),
    ('spc_capability_history', 'Only coordinators can manage capability history'),
    ('spc_measurements', 'Operators insert own spc measurements'),
    ('system_metrics', 'Managers and admins can read system metrics'),
    ('technical_sheet_audit_logs', 'Elevated or published sheets audit visibility'),
    ('tpm_executions', 'Elevated can delete tpm executions'),
    ('tpm_executions', 'Technician or elevated can update tpm executions'),
    ('tpm_executions', 'Technicians can insert own tpm executions'),
    ('tpm_notification_logs', 'Users can insert own log entries'),
    ('tpm_parameter_alerts', 'Coordinators and admins can manage alerts'),
    ('tpm_parameter_alerts', 'Managers can create parameter alerts'),
    ('user_roles', 'AAL2 required for user_roles deletes'),
    ('user_roles', 'AAL2 required for user_roles inserts'),
    ('user_roles', 'AAL2 required for user_roles updates'),
    ('user_roles', 'Staff can update non-privileged roles'),
    ('user_roles', 'Staff can view all user_roles')
    ) AS t(tab, pol)
  LOOP
    IF to_regclass('public.' || quote_ident(v_item.tab)) IS NULL
       OR NOT EXISTS (
      SELECT 1 FROM pg_policies
       WHERE schemaname = 'public' AND tablename = v_item.tab AND policyname = v_item.pol
    ) THEN
      v_ausente := v_ausente + 1;
      RAISE WARNING 'etapa 150: policy ausente, ignorada: public.%.%', v_item.tab, v_item.pol;
      CONTINUE;
    END IF;

    SELECT qual, with_check, cmd::text
      INTO v_using, v_check, v_cmd
      FROM pg_policies
     WHERE schemaname = 'public' AND tablename = v_item.tab AND policyname = v_item.pol;

    v_qtem := (v_cmd IN ('UPDATE', 'ALL')) AND v_check IS NOT NULL;
    v_novo_using := v_using;
    v_novo_check := v_check;

    IF v_novo_using IS NOT NULL THEN
      v_novo_using := regexp_replace(v_novo_using, 'auth\.uid\(\)', '(SELECT auth.uid() AS uid)', 'g');
      v_novo_using := regexp_replace(v_novo_using, 'auth\.jwt\(\)', '(SELECT auth.jwt() AS jwt)', 'g');
    END IF;
    IF v_qtem THEN
      v_novo_check := regexp_replace(v_novo_check, 'auth\.uid\(\)', '(SELECT auth.uid() AS uid)', 'g');
      v_novo_check := regexp_replace(v_novo_check, 'auth\.jwt\(\)', '(SELECT auth.jwt() AS jwt)', 'g');
    END IF;

    IF coalesce(v_novo_using, '') = coalesce(v_using, '')
       AND coalesce(v_novo_check, '') = coalesce(v_check, '') THEN
      CONTINUE;
    END IF;

    IF (v_novo_using ~ 'auth\.(uid|jwt)\(\)' AND v_novo_using !~ '\(SELECT (auth\.uid|auth\.jwt)\(\) AS (uid|jwt)\)')
       OR (v_qtem AND v_novo_check ~ 'auth\.(uid|jwt)\(\)' AND v_novo_check !~ '\(SELECT (auth\.uid|auth\.jwt)\(\) AS (uid|jwt)\)') THEN
      v_recusada := v_recusada + 1;
      RAISE WARNING 'etapa 150: definição viva divergente, policy mantida intocada: public.%.% (%)',
        v_item.tab, v_item.pol, v_cmd;
      CONTINUE;
    END IF;

    v_q := '';
    IF coalesce(v_novo_using, '') <> coalesce(v_using, '') THEN
      v_q := v_q || ' USING (' || v_novo_using || ')';
    END IF;
    IF v_qtem AND coalesce(v_novo_check, '') <> coalesce(v_check, '') THEN
      v_q := v_q || ' WITH CHECK (' || v_novo_check || ')';
    END IF;

    EXECUTE format('ALTER POLICY %I ON public.%I%s', v_item.pol, v_item.tab, v_q);
    v_alterado := v_alterado + 1;
  END LOOP;

  RAISE NOTICE 'etapa 150: % policies envolvidas, % ausentes, % mantidas intactas por divergência',
    v_alterado, v_ausente, v_recusada;
END $$;