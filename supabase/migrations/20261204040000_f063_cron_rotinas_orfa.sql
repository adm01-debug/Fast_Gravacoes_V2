-- Etapa 063 (fecha 200, 201, 202 e 204) — agenda as rotinas que existiam mas
-- que ninguém disparava. Até aqui: `cleanup-security-logs`, `calculate-rankings`,
-- `calculate-inventory-intelligence` e `daily-maintenance-summary` estavam
-- publicadas, nunca eram chamadas pelo aplicativo e não tinham `cron.job`,
-- embora RETENCAO-DE-LOGS.md e LGPD.md descrevessem a retenção como ativa.
--
-- Decisão do dono (negócio): as quatro rodam.
--   cleanup-security-logs            diário  06:00 UTC  (03:00 BRT) — retenção LGPD
--   calculate-rankings               diário  06:10 UTC  (03:10 BRT) — gamificação
--   calculate-inventory-intelligence diário 06:20 UTC  (03:20 BRT) — sugestão de compra
--   daily-maintenance-summary        06:35 UTC (03:35 BRT) — resumo antes do expediente
-- Nenhum horário colide com job existente nem entre si, e nenhum deles escreve
-- na mesma tabela dos outros no mesmo minuto.
--
-- `metrics-collector` (etapa 203) NÃO entra: já é disparado por
-- `metrics-collector-every-5min` desde 20261126120000_restore_internal_cron_calls.sql.
--
-- Padrão idêntico ao de 20261203270000_f116_agendar_backup.sql: URL base e
-- segredos vêm de `app_private.runtime_config` (nada literal aqui), e o job é
-- removido antes de ser criado — reexecutar não duplica.
DO $$
DECLARE
  v_base_url text := app_private.functions_base_url();
  v_auth  text;
  v_cron  text;
  v_item  record;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente — rotinas da etapa 063 não agendadas neste ambiente';
    RETURN;
  END IF;

  IF coalesce(v_base_url, '') = '' THEN
    RAISE NOTICE 'functions_base_url vazio — rotinas da etapa 063 não agendadas';
    RETURN;
  END IF;

  v_auth := 'Bearer ' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = 'service_role_key'), '');
  v_cron := coalesce((SELECT value FROM app_private.runtime_config WHERE key = 'cron_secret'), '');

  IF v_cron = '' THEN
    RAISE NOTICE 'cron_secret ausente em runtime_config — funções exigem o cabeçalho x-cron-secret; nada agendado';
    RETURN;
  END IF;

  FOR v_item IN
    SELECT t.* FROM (VALUES
      ('cleanup-security-logs-daily',            '0 6 * * *',  '/cleanup-security-logs'),
      ('calculate-rankings-daily',               '10 6 * * *', '/calculate-rankings'),
      ('calculate-inventory-intelligence-daily', '20 6 * * *', '/calculate-inventory-intelligence'),
      ('daily-maintenance-summary-daily',        '35 6 * * *', '/daily-maintenance-summary')
    ) AS t(job, sched, path)
  LOOP
    BEGIN
      PERFORM cron.unschedule(v_item.job);
    EXCEPTION WHEN OTHERS THEN
      NULL; -- job ainda não existia
    END;

    PERFORM cron.schedule(
      v_item.job,
      v_item.sched,
      format(
        $cmd$SELECT net.http_post(url := %L || %L, headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', %L, 'x-cron-secret', %L), body := '{}'::jsonb)$cmd$,
        v_base_url, v_item.path, v_auth, v_cron
      )
    );
    RAISE NOTICE 'etapa 063: % agendado (% UTC)', v_item.job, v_item.sched;
  END LOOP;
END $$;