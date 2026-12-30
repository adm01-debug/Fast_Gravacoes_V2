-- ============================================================================
-- A.8.15 — as conquistas dos operadores só saíam por clique manual.
--
-- `supabase/functions/calculate-rankings` grava `operator_achievements`
-- (index.ts:240-299) e já aceita chamada de cron (`requireCronSecret` com
-- `failClosed`). Mas nada a chamava sozinha: a tabela vivia em 0 linhas
-- (stats.md) até alguém abrir a tela de ranking e clicar.
--
-- A N36 agendou `public.refresh_operator_rankings(...)`, que recalcula os
-- quadros direto no banco — mas não toca em `operator_achievements`. São duas
-- rotinas complementares, não duplicadas: aqui só entram as conquistas.
--
-- Horário: 02:45, depois das três janelas da N36 (02:05 diária, 02:15 semanal,
-- 02:25 mensal) e antes de qualquer rotina das 03h. URL e segredos vêm de
-- `app_private.runtime_config`, nunca literais. Reexecutar não duplica.
--
-- Idempotente. Rollback:
--   SELECT cron.unschedule('operator-achievements-daily');
-- ============================================================================

DO $$
DECLARE
  v_base_url text := app_private.functions_base_url();
BEGIN
  IF to_regprocedure('cron.schedule(text,text,text)') IS NULL THEN
    RAISE WARNING 'pg_cron ausente: conquistas (A.8.15) nao foram agendadas.';
    RETURN;
  END IF;

  IF coalesce(v_base_url, '') = '' THEN
    RAISE WARNING 'functions_base_url vazio: conquistas (A.8.15) nao foram agendadas.';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'operator-achievements-daily') THEN
    PERFORM cron.unschedule('operator-achievements-daily');
  END IF;

  PERFORM cron.schedule(
    'operator-achievements-daily',
    '45 2 * * *',
    format(
      $cmd$SELECT net.http_post(url := %L || '/calculate-rankings', headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', coalesce(app_private.runtime_config_get('cron_secret'), ''), 'Authorization', 'Bearer ' || coalesce(app_private.runtime_config_get('service_role_key'), '')), body := '{}'::jsonb, timeout_milliseconds := 120000)$cmd$,
      v_base_url
    )
  );
END $$;

-- Verificacao: SELECT jobname, schedule, active FROM cron.job
--              WHERE jobname = 'operator-achievements-daily';
