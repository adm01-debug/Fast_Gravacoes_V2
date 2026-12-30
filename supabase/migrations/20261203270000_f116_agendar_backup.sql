-- Etapa 116 — agenda a rotina de backup própria todo dia às 06:30 UTC
-- (03:30 em São Paulo). Antes desta migration a função existia mas nenhum
-- `cron.job` a chamava: o `backup_logs` tinha 0 linhas não porque a rotina
-- falhasse, mas porque nunca era disparada.
--
-- Horário escolhido para não colidir com os crons existentes (03:15
-- purge-old-logs, 03:20 rollup-cron-p95, 04:07 archive-finished-jobs,
-- 04:10 refresh-machine-health) nem com o dump do GitHub às 05:17.
--
-- Mesmo padrão dos outros agendamentos: URL base e segredos vêm de
-- `app_private.runtime_config` (nunca literais nesta migration), e o job é
-- removido antes de ser criado — reexecutar não duplica.
--
-- Recusa consciente: `error_logs` não entra no backup (1,3 GB dos 1,4 GB do
-- banco, log descartável). O dump do repositório cobre schema e o resto.
DO $$
DECLARE
  v_base_url text := app_private.functions_base_url();
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente — backup-scheduler não agendado neste ambiente';
    RETURN;
  END IF;

  BEGIN
    PERFORM cron.unschedule('backup-scheduler-daily');
  EXCEPTION WHEN OTHERS THEN
    NULL; -- job ainda não existia
  END;

  IF coalesce(v_base_url, '') = '' THEN
    RAISE NOTICE 'functions_base_url vazio — backup-scheduler não agendado';
    RETURN;
  END IF;

  PERFORM cron.schedule(
    'backup-scheduler-daily',
    '30 6 * * *',
    format(
      $cmd$SELECT net.http_post(url := %L || '/backup-scheduler', headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = 'service_role_key'), ''), 'x-cron-secret', coalesce((SELECT value FROM app_private.runtime_config WHERE key = 'cron_secret'), '')), body := '{}'::jsonb)$cmd$,
      v_base_url
    )
  );
END $$;
