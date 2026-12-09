-- G16 / A.4.49 / A.4.50 — as duas funcoes de TPM que eram placeholder vazio
-- (corpo = NULL / so comentario, criadas em 08/05/2026) passam a fazer o que o
-- nome promete, em vez de serem apagadas:
--
--   * process_tpm_notifications_cron()  — entrada SQL do agendador: dispara a edge
--     function `tpm-notifications` (enfileira os avisos de prazo e processa a
--     fila com retentativa). E o que o job de pg_cron `tpm-notifications-every-hour`
--     passa a executar. So service_role/postgres executam.
--   * check_tpm_schedules_notifications() — "verificar agora" sob demanda, usada
--     pelo botao da fila de notificacoes TPM. Exige coordinator/manager/admin e
--     delega a mesma rotina, entao nao existe segunda regra de aviso para divergir.
--
-- Nenhuma dropa objeto; tabela/fila/indices ficam intocados. CREATE OR REPLACE
-- mantem a assinatura `() RETURNS void` das originais.

BEGIN;

CREATE OR REPLACE FUNCTION public.process_tpm_notifications_cron()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app_private, pg_temp
AS $$
DECLARE
  v_base_url text;
  v_cron_secret text;
  v_service_key text;
BEGIN
  v_base_url := coalesce(app_private.functions_base_url(), '');
  IF v_base_url = '' THEN
    RAISE EXCEPTION 'functions_base_url vazio — notificacao TPM nao disparada'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT rc.value INTO v_cron_secret FROM app_private.runtime_config rc WHERE rc.key = 'cron_secret';
  SELECT rc.value INTO v_service_key FROM app_private.runtime_config rc WHERE rc.key = 'service_role_key';
  IF coalesce(v_cron_secret, '') = '' THEN
    RAISE EXCEPTION 'cron_secret ausente em app_private.runtime_config — notificacao TPM nao disparada'
      USING ERRCODE = 'P0001';
  END IF;

  PERFORM net.http_post(
    url := v_base_url || '/tpm-notifications',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', v_cron_secret,
      'Authorization', 'Bearer ' || coalesce(v_service_key, '')
    ),
    body := '{}'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.check_tpm_schedules_notifications()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app_private, pg_temp
AS $$
BEGIN
  IF NOT (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  ) THEN
    RAISE EXCEPTION 'permissao_negada: so coordenador, gerente ou admin verifica os prazos de TPM'
      USING ERRCODE = '42501';
  END IF;

  PERFORM public.process_tpm_notifications_cron();
END;
$$;

REVOKE ALL ON FUNCTION public.process_tpm_notifications_cron() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_tpm_notifications_cron() TO service_role;

REVOKE ALL ON FUNCTION public.check_tpm_schedules_notifications() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_tpm_schedules_notifications() TO authenticated, service_role;

COMMENT ON FUNCTION public.process_tpm_notifications_cron() IS
  'Dispara a edge function tpm-notifications (avisos de prazo + fila com retentativa). Chamada pelo pg_cron.';
COMMENT ON FUNCTION public.check_tpm_schedules_notifications() IS
  'Verificar agora: coordenador/gerente/admin dispara a mesma rotina do agendador. Usada em TPMNotificationQueue.';

-- O job horario criado na G13 chamava net.http_post direto; passa a chamar a funcao,
-- para existir um unico caminho (agendador e botao) e um unico lugar a corrigir.
DO $$
DECLARE
  v_pronto boolean := false;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE WARNING 'pg_cron indisponivel — notificacao TPM nao agendada';
    RETURN;
  END IF;

  -- So agenda quando a funcao conseguiria disparar (url + segredo presentes), igual a G13.
  SELECT coalesce(app_private.functions_base_url(), '') <> ''
     AND EXISTS (SELECT 1 FROM app_private.runtime_config rc
                  WHERE rc.key = 'cron_secret' AND coalesce(rc.value, '') <> '')
    INTO v_pronto;

  IF NOT v_pronto AND NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tpm-notifications-every-hour') THEN
    RAISE WARNING 'url/cron_secret ausentes — notificacao TPM nao agendada';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'tpm-notifications-every-hour') THEN
    PERFORM cron.unschedule('tpm-notifications-every-hour');
  END IF;
  PERFORM cron.schedule(
    'tpm-notifications-every-hour',
    '5 * * * *',
    'SELECT public.process_tpm_notifications_cron()'
  );
EXCEPTION WHEN undefined_table OR invalid_schema_name THEN
  RAISE WARNING 'cron/app_private indisponiveis — notificacao TPM nao agendada';
END;
$$;

COMMIT;
