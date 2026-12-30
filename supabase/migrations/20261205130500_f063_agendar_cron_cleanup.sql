-- F063 (complemento) -- agendar o cron-cleanup, que nunca rodou.
--
-- Causa: a etapa 063 tirou do papel as rotinas que estavam no ar sem
-- agendamento, mas a lista dela ficou com cleanup-security-logs,
-- calculate-rankings, calculate-inventory-intelligence e
-- daily-maintenance-summary. A cron-cleanup ficou de fora.
--
-- Ela e a unica rotina que faz duas coisas que o sistema promete:
--   * purga de logs pela politica de retencao (purge_old_logs);
--   * arquivamento de OS finalizadas ha mais de 180 dias
--     (archive_finished_jobs, criada na etapa 038), que tira a OS pesada do
--     conjunto vivo sem perder nada -- copia a OS e os filhos para
--     archived_jobs antes de apagar.
--
-- Sem agendamento, o banco cresce sem limite e a etapa 038 nunca acontece na
-- pratica. Horario 06:50: depois de backup (06:30) e das demais limpezas, e
-- antes do resumo diario (06:35) nao conflita porque a purga leva segundos.
--
-- Mesmo padrao da etapa 063: idempotente, exige pg_cron, base URL,
-- service_role_key e cron_secret (a funcao usa requireCronSecret failClosed).

DO $$
DECLARE
  v_base_url text := app_private.functions_base_url();
  v_auth text;
  v_cron text;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente -- cron-cleanup nao agendado neste ambiente';
    RETURN;
  END IF;

  IF coalesce(v_base_url, '') = '' THEN
    RAISE NOTICE 'functions_base_url vazio -- cron-cleanup nao agendado';
    RETURN;
  END IF;

  v_auth := 'Bearer ' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = 'service_role_key'), '');
  v_cron := coalesce((SELECT value FROM app_private.runtime_config WHERE key = 'cron_secret'), '');

  IF v_cron = '' THEN
    RAISE NOTICE 'cron_secret ausente em runtime_config -- cron-cleanup nao agendado';
    RETURN;
  END IF;

  BEGIN
    PERFORM cron.unschedule('cron-cleanup-daily');
  EXCEPTION WHEN OTHERS THEN
    NULL; -- job ainda nao existia
  END;

  PERFORM cron.schedule(
    'cron-cleanup-daily',
    '50 6 * * *',
    format(
      $cmd$SELECT net.http_post(url := %L || %L, headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', %L, 'x-cron-secret', %L), body := '{}'::jsonb)$cmd$,
      v_base_url, '/cron-cleanup', v_auth, v_cron
    )
  );

  RAISE NOTICE 'cron-cleanup agendado para 06:50 diario.';
END $$;
