-- G13 / A.4.3 / A.4.10 / A.4.36 — a notificacao de manutencao preventiva nunca
-- era executada: `tpm-notifications` (que enfileira os avisos de prazo e
-- processa a fila `tpm_notification_queue` com retentativa) existe, e a edge
-- ja usa `requireCronSecret` no estilo cron-only, mas nenhum job a chamava.
-- Resultado medido: fila com 0 linhas e nenhum e-mail de TPM entregue.
--
-- Mesmo padrao da 20261126120000 (url derivada de `app_private.functions_base_url`,
-- segredo em `app_private.runtime_config`), horario: de hora em hora, porque a
-- janela de dedupe do proprio codigo (JANELA_DEDUPE_MS) e de 24 h e o teto de
-- processamento por execucao e de 10 itens da fila.

DO $$
DECLARE
  v_base_url text := '';
  v_cron_secret text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE WARNING 'pg_cron indisponivel — notificacao TPM nao agendada';
    RETURN;
  END IF;

  BEGIN
    SELECT app_private.functions_base_url() INTO v_base_url;
  EXCEPTION WHEN others THEN
    v_base_url := '';
  END;

  IF coalesce(v_base_url, '') = '' THEN
    RAISE WARNING 'functions_base_url vazio — notificacao TPM nao agendada';
    RETURN;
  END IF;

  SELECT rc.value INTO v_cron_secret FROM app_private.runtime_config rc WHERE rc.key = 'cron_secret';
  IF coalesce(v_cron_secret, '') = '' THEN
    RAISE WARNING 'cron_secret ausente em app_private.runtime_config — notificacao TPM nao agendada';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tpm-notifications-every-hour') THEN
    PERFORM cron.unschedule('tpm-notifications-every-hour');
  END IF;

  PERFORM cron.schedule(
    'tpm-notifications-every-hour',
    '5 * * * *',
    format(
      'SELECT net.http_post(url := app_private.functions_base_url() || %L, headers := jsonb_build_object('
      '''Content-Type'', ''application/json'', '
      '''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), '
      '''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')'
      '), body := ''{}''::jsonb)',
      '/tpm-notifications'
    )
  );
END $$;
