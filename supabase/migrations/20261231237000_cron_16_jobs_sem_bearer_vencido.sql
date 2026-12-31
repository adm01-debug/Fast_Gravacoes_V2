-- ============================================================================
-- CRON-16 — os 16 jobs do pg_cron param de carregar a chave vencida.
--
-- Medido em producao (31/12/2026): 16 jobs de cron.job montavam
--   'Authorization', 'Bearer ' || runtime_config.service_role_key
-- no cabecalho de app_private.enfileirar_cron. Todos os 16 ja mandam
-- 'x-cron-secret', e os 16 destinos aceitam esse segredo (requireCronSecret ou
-- requireUserOrCronSecret). O Bearer da chave antiga era lixo no cabecalho e
-- ainda lia a chave vencida a cada execucao.
--
-- Esta migration reescreve cron.job.command tirando o par Authorization/Bearer
-- e mantendo todo o resto do comando (URL, corpo, timeout e x-cron-secret).
-- Nao cria, apaga nem reagenda job: so troca o comando.
--
-- Idempotente: job ja sem a chave nao e tocado. Rollback:
--   supabase/rollbacks/20261231237000_cron_16_jobs_volta_ao_bearer.sql
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $cron16$
DECLARE
  v_novo text;
  v_mudados int := 0;
BEGIN
  WITH alvo(nome, cmd) AS (
    VALUES
('auto-promote-jobs-fallback', $cmd$SELECT app_private.enfileirar_cron(url := (SELECT value FROM app_private.runtime_config WHERE key = ''functions_base_url'') || ''/auto-promote-jobs'', headers := jsonb_build_object( ''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')))$cmd$),
('backup-scheduler-daily', $cmd$SELECT app_private.enfileirar_cron(url := ''https://uoujzvpecohinketylud.supabase.co/functions/v1'' || ''/backup-scheduler'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')))$cmd$),
('calculate-inventory-intelligence-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/calculate-inventory-intelligence'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), '''')))$cmd$),
('calculate-rankings-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/calculate-rankings'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), '''')))$cmd$),
('cleanup-security-logs-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/cleanup-security-logs'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), '''')))$cmd$),
('cron-alert-email-every-30min', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/cron-alert-email'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')))$cmd$),
('cron-cleanup-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/cron-cleanup'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), '''')))$cmd$),
('daily-maintenance-summary-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/daily-maintenance-summary'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), '''')))$cmd$),
('health-monitor-every-5min', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/health-monitor'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')))$cmd$),
('metrics-collector-every-5min', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/metrics-collector'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')))$cmd$),
('operator-achievements-daily', $cmd$SELECT app_private.enfileirar_cron(url := ''https://uoujzvpecohinketylud.supabase.co/functions/v1'' || ''/calculate-rankings'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), '''')), body := ''{}''::jsonb, timeout_milliseconds := 120000)$cmd$),
('security-alert-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/security-alert'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')))$cmd$),
('send-email-report-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/send-email-report'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')), body := ''{"report_type": "daily"}''::jsonb)$cmd$),
('send-email-report-monthly', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/send-email-report'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')), body := ''{"report_type": "monthly"}''::jsonb)$cmd$),
('send-email-report-weekly', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/send-email-report'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')), body := ''{"report_type": "weekly"}''::jsonb)$cmd$),
('tpm-notifications-daily', $cmd$SELECT app_private.enfileirar_cron(url := app_private.functions_base_url() || ''/tpm-notifications'', headers := jsonb_build_object(''Content-Type'', ''application/json'', ''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), '''')))$cmd$)
  )
  UPDATE cron.job j
     SET command = alvo.cmd
    FROM alvo
   WHERE j.jobname = alvo.nome
     AND j.command IS DISTINCT FROM alvo.cmd;

  GET DIAGNOSTICS v_mudados = ROW_COUNT;
  RAISE NOTICE 'CRON-16: % job(s) sem o Bearer da chave vencida', v_mudados;

  -- Sobrou chave em algum comando? Avisa alto: o objetivo e nenhum.
  IF EXISTS (SELECT 1 FROM cron.job WHERE command LIKE '%service_role_key%') THEN
    RAISE WARNING 'CRON-16: ainda ha job citando service_role_key';
  END IF;
END
$cron16$;

COMMIT;