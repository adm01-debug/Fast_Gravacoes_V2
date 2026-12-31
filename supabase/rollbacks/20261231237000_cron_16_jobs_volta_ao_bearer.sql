-- ============================================================================
-- Desfazer de 20261231237000_cron_16_jobs_sem_bearer_vencido.sql
-- Repoe cron.job.command exatamente como esta hoje em producao (medido 31/12/2026),
-- com o par 'Authorization', 'Bearer ' || service_role_key. So para reverter a
-- migration; nao e caminho de operacao normal.
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $cron16r$
DECLARE
  v_novo text;
  v_volta int := 0;
BEGIN
  WITH alvo(jobid, nome, cmd) AS (
    VALUES
(1, 'auto-promote-jobs-fallback', $cmd$SELECT app_private.enfileirar_cron(url := (SELECT value FROM app_private.runtime_config WHERE key = ''functions_base_url'') || ''/auto-promote-jobs'', headers := jsonb_build_object( ''Content-Type'', ''application/json'', ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), ''''), ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')))$cmd$),
(2, 'backup-scheduler-daily', $cmd$SELECT app_private.enfileirar_cron(url := ''https://uoujzvpecohinketylud.supabase.co/functions/v1'' || ''/backup-scheduler'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), ''''), ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')))$cmd$),
(3, 'calculate-inventory-intelligence-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/calculate-inventory-intelligence'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce(app_private.runtime_config_get(''service_role_key''), '''')))$cmd$),
(4, 'calculate-rankings-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/calculate-rankings'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce(app_private.runtime_config_get(''service_role_key''), '''')))$cmd$),
(5, 'cleanup-security-logs-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/cleanup-security-logs'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce(app_private.runtime_config_get(''service_role_key''), '''')))$cmd$),
(6, 'cron-alert-email-every-30min', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/cron-alert-email'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')))$cmd$),
(7, 'cron-cleanup-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/cron-cleanup'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce(app_private.runtime_config_get(''service_role_key''), '''')))$cmd$),
(8, 'daily-maintenance-summary-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/daily-maintenance-summary'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce(app_private.runtime_config_get(''service_role_key''), '''')))$cmd$),
(9, 'health-monitor-every-5min', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/health-monitor'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')))$cmd$),
(10, 'metrics-collector-every-5min', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/metrics-collector'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')))$cmd$),
(11, 'operator-achievements-daily', $cmd$SELECT app_private.enfileirar_cron(url := ''https://uoujzvpecohinketylud.supabase.co/functions/v1'' || ''/calculate-rankings'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce(app_private.runtime_config_get(''service_role_key''), '''')), body := ''{}''::jsonb, timeout_milliseconds := 120000)$cmd$),
(12, 'security-alert-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/security-alert'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')))$cmd$),
(13, 'send-email-report-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/send-email-report'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')), body := ''{"report_type": "daily"}''::jsonb)$cmd$),
(14, 'send-email-report-monthly', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/send-email-report'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')), body := ''{"report_type": "monthly"}''::jsonb)$cmd$),
(15, 'send-email-report-weekly', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/send-email-report'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')), body := ''{"report_type": "weekly"}''::jsonb)$cmd$),
(16, 'tpm-notifications-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/tpm-notifications'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')))$cmd$)
  )
  UPDATE cron.job j
     SET command = alvo.cmd
    FROM alvo
   WHERE j.jobid = alvo.jobid
     AND j.jobname = alvo.nome
     AND j.command IS DISTINCT FROM alvo.cmd;

  GET DIAGNOSTICS v_volta = ROW_COUNT;
  RAISE NOTICE 'CRON-16 desfazer: % job(s) de volta ao comando original', v_volta;
END
$cron16r$;

COMMIT;