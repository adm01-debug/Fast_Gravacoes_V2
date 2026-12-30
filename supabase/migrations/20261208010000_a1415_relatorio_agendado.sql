-- A.14.15 / A.14.30 — relatorio agendado por e-mail.
--
-- `send-email-report` tinha contrato completo (periodo, destinatarios, filtros)
-- e um cron diario criado em 20261207180000_g19 — mas o job mandava corpo
-- `'{}'`, sem `report_type`/`recipients`/periodo, entao a funcao respondia 400
-- em toda execucao e nenhum relatorio saia. A edge function passou a aceitar
-- a chamada do agendador sem corpo: o periodo sai da frequencia e os
-- destinatarios sao coordenadores/gerentes/admin ativos.
--
-- Aqui o agendamento ganha semanal e mensal, e o comando passa a ler URL e
-- segredos de `app_private.runtime_config` NA EXECUCAO (padrao da
-- 20261126120000): rotacionar CRON_SECRET nao exige reagendar.
--
--   07:20 UTC (04:20 BRT) diario   — fecha o dia anterior (mesmo horario de antes)
--   07:30 UTC (04:30 BRT) segunda  — fecha a semana anterior
--   07:40 UTC (04:40 BRT) dia 1    — fecha o mes anterior
--
-- Os jobs antigos sao removidos antes de recriar; reexecutar nao duplica.
BEGIN;

DO $$
DECLARE
  v_base text := app_private.functions_base_url();
  v_cron text;
  v_item record;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente — relatorio agendado nao registrado neste ambiente';
    RETURN;
  END IF;

  IF coalesce(v_base, '') = '' THEN
    RAISE NOTICE 'functions_base_url vazio — relatorio agendado nao registrado';
    RETURN;
  END IF;

  SELECT value INTO v_cron FROM app_private.runtime_config WHERE key = 'cron_secret';
  IF coalesce(v_cron, '') = '' THEN
    RAISE NOTICE 'cron_secret ausente em runtime_config — send-email-report exige x-cron-secret; nada agendado';
    RETURN;
  END IF;

  FOR v_item IN
    SELECT * FROM (VALUES
      ('send-email-report-daily',   '20 7 * * *',  '{"report_type":"daily"}'::jsonb),
      ('send-email-report-weekly',  '30 7 * * 1',  '{"report_type":"weekly"}'::jsonb),
      ('send-email-report-monthly', '40 7 1 * *',  '{"report_type":"monthly"}'::jsonb)
    ) AS t(jobname, schedule, payload)
  LOOP
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = v_item.jobname) THEN
      PERFORM cron.unschedule(v_item.jobname);
    END IF;

    PERFORM cron.schedule(
      v_item.jobname,
      v_item.schedule,
      format(
        'SELECT net.http_post(url := app_private.functions_base_url() || %L, headers := jsonb_build_object('
        '''Content-Type'', ''application/json'', '
        '''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), '
        '''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')'
        '), body := %L::jsonb)',
        '/send-email-report',
        v_item.payload::text
      )
    );
    RAISE NOTICE 'A.14.15: % registrado (% UTC)', v_item.jobname, v_item.schedule;
  END LOOP;
END $$;

COMMIT;
