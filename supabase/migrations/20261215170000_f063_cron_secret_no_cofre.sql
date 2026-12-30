-- F063 / TAREFA do coordenador (15/12): os jobs `cleanup-security-logs-daily`
-- (20261204040000) e `cron-cleanup-daily` (20261205125000) foram agendados
-- depois de 20261129190000 e continuaram montando o comando do cron com
-- `format(%L, ..., v_auth, v_cron)` -- a service_role_key e o cron_secret
-- ficavam escritos em texto dentro de `cron.job.command`. Qualquer leitura de
-- `cron.job` (dump, log, suporte, outro tenant) expunha as duas chaves.
--
-- Agora o comando resolve os segredos em app_private.runtime_config na hora
-- da execucao, exatamente como os jobs de 20261129190000: o texto do job nao
-- contem chave nenhuma.
--
-- Horarios preservados (06:00 e 06:50 UTC). Idempotente: desagenda antes de
-- criar; nao age em ambiente sem pg_cron nem sem URL base.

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

  FOR v_item IN
    SELECT * FROM (VALUES
      ('cleanup-security-logs-daily', '0 6 * * *',  '/cleanup-security-logs'),
      ('cron-cleanup-daily',          '50 6 * * *', '/cron-cleanup')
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

  IF coalesce(app_private.runtime_config_get('cron_secret'), '') = '' THEN
    RAISE WARNING 'cron_secret ausente em app_private.runtime_config -- as edges recusam a chamada ate a chave ser gravada';
  END IF;
END $$;
