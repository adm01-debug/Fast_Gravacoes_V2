-- F063 (continua??o da 20261215170000): aquela migration tirou a chave em texto
-- de `cleanup-security-logs-daily` e `cron-cleanup-daily`, mas quatro jobs
-- nasceram em 20261204040000 com `format(%L, ..., v_auth, v_cron)`. Tres deles
-- ficaram de fora e continuam com `service_role_key` e `cron_secret` escritos
-- em texto dentro de `cron.job.command`:
--
--   calculate-rankings-daily               10 6 * * *
--   calculate-inventory-intelligence-daily 20 6 * * *
--   daily-maintenance-summary-daily        35 6 * * *
--
-- Conferido no banco de producao em 17/12: era a unica exposicao restante
-- (os demais 28 jobs ja resolvem os segredos em tempo de execucao).
--
-- Agora o comando resolve os valores em app_private.runtime_config na hora do
-- disparo, igual aos jobs de 20261129190000 e da 20261215170000: o texto do job
-- nao contem chave nenhuma. Horarios e payload preservados. Idempotente
-- (desagenda antes de criar) e nao age em ambiente sem pg_cron, sem URL base
-- ou sem `cron_secret` -- nesses casos apenas avisa.
DO $$
DECLARE
  v_item record;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente -- jobs nao reagendados neste ambiente';
    RETURN;
  END IF;

  IF coalesce(app_private.functions_base_url(), '') = '' THEN
    RAISE NOTICE 'functions_base_url vazio -- jobs nao reagendados';
    RETURN;
  END IF;

  IF coalesce(app_private.runtime_config_get('cron_secret'), '') = '' THEN
    RAISE NOTICE 'cron_secret ausente em app_private.runtime_config -- as edges recusam a chamada; jobs mantidos como estao';
    RETURN;
  END IF;

  FOR v_item IN
    SELECT * FROM (VALUES
      ('calculate-rankings-daily',               '10 6 * * *', '/calculate-rankings'),
      ('calculate-inventory-intelligence-daily', '20 6 * * *', '/calculate-inventory-intelligence'),
      ('daily-maintenance-summary-daily',        '35 6 * * *', '/daily-maintenance-summary')
    ) AS t(job, sched, path)
  LOOP
    BEGIN
      PERFORM cron.unschedule(v_item.job);
    EXCEPTION WHEN OTHERS THEN
      NULL; -- job ainda nao existia
    END;

    PERFORM cron.schedule(
      v_item.job,
      v_item.sched,
      format(
        'SELECT net.http_post(url := app_private.functions_base_url() || %L, headers := jsonb_build_object('
        '''Content-Type'', ''application/json'', '
        '''x-cron-secret'', coalesce(app_private.runtime_config_get(''cron_secret''), ''''), '
        '''Authorization'', ''Bearer '' || coalesce(app_private.runtime_config_get(''service_role_key''), '''')'
        '), body := ''{}''::jsonb)',
        v_item.path
      )
    );
    RAISE NOTICE 'job % reagendado sem chave no comando', v_item.job;
  END LOOP;
END $$;
