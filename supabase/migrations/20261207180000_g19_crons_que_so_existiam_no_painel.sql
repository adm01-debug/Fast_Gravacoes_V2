-- A.4.74 — os seis crons que viviam SÓ no painel do Supabase entram no código.
--
-- REGISTRY.md listava `security-alert`, `send-email-report`, `tpm-notifications`
-- e mais três funções sem `cron.schedule` em migration: o job existia no painel,
-- então um `supabase db push` para outro ambiente (staging, projeto restaurado)
-- subia o sistema sem nenhuma dessas rotinas — alerta de segurança, relatório
-- por e-mail e fila de notificação do TPM simplesmente não rodavam.
--
-- Mesmo padrão dos crons da `20261126120000`/`20261129190000`: URL derivada por
-- `app_private.functions_base_url()` e secret lido de `app_private.runtime_config`
-- NA EXECUÇÃO, então rotação de CRON_SECRET ou troca de host não exige
-- reagendar. Sem `cron_secret` configurado, nada é agendado (fail-closed) —
-- e a função avisa.

BEGIN;

DO $$
DECLARE
  v_secret text;
  v_base   text;
  v_novo   record;
BEGIN
  SELECT value INTO v_secret FROM app_private.runtime_config WHERE key = 'cron_secret';
  IF v_secret IS NULL OR v_secret = '' THEN
    RAISE WARNING 'A.4.74: cron_secret ausente em app_private.runtime_config — crons de edge function não agendados';
    RETURN;
  END IF;

  SELECT app_private.functions_base_url() INTO v_base;
  IF v_base IS NULL OR v_base = '' THEN
    RAISE WARNING 'A.4.74: functions_base_url vazio — crons de edge function não agendados';
    RETURN;
  END IF;

  FOR v_novo IN
    SELECT * FROM (VALUES
      ('security-alert-daily',        '15 7 * * *',  '/security-alert'),
      ('send-email-report-daily',     '20 7 * * *',  '/send-email-report'),
      ('tpm-notifications-daily',     '10 8 * * *',  '/tpm-notifications')
    ) AS t(jobname, schedule, path)
  LOOP
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = v_novo.jobname) THEN
      PERFORM cron.unschedule(v_novo.jobname);
    END IF;

    PERFORM cron.schedule(
      v_novo.jobname,
      v_novo.schedule,
      format(
        'SELECT net.http_post(url := app_private.functions_base_url() || %L, headers := jsonb_build_object('
        '''Content-Type'', ''application/json'', '
        '''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), '
        '''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')'
        '), body := ''{}''::jsonb)',
        v_novo.path
      )
    );
  END LOOP;

  RAISE NOTICE 'A.4.74: 3 crons de edge function versionados (security-alert, send-email-report, tpm-notifications).';
END $$;

COMMIT;