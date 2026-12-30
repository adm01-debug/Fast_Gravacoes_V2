-- G16b / A.4.49 / A.4.50 — as duas funcoes de TPM que eram placeholder vazio
-- (corpo = NULL / so comentario, criadas em 08/05/2026) passam a fazer o que o
-- nome promete, em vez de serem apagadas:
--
--   * process_tpm_notifications_cron()  — entrada SQL do agendador: enfileira os
--     avisos de prazo (enqueue_tpm_maintenance_notifications, da F132) e dispara a
--     edge function `tpm-notifications`, que envia a fila com retentativa. E o que o job de pg_cron `tpm-notifications-every-hour`
--     passa a executar. So service_role/postgres executam.
--   * check_tpm_schedules_notifications() — "verificar agora" sob demanda, usada
--     pelo botao da fila de notificacoes TPM. Exige coordinator/manager/admin e
--     delega a mesma rotina, entao nao existe segunda regra de aviso para divergir.
--
-- ATENCAO: a `20261207150000_g16_remove_funcoes_tpm_vazias` (DROP das duas funcoes)
-- ja rodou em producao; por isso as funcoes sao RECRIADAS aqui (CREATE OR REPLACE
-- cria se nao existir), numa versao nova. Nenhuma dropa objeto; tabela/fila/indices ficam intocados. CREATE OR REPLACE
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

  -- Primeiro enfileira os avisos de prazo (regra da F132); depois a edge envia a fila.
  -- Sem a F132 aplicada, so processa a fila que ja existe.
  IF to_regprocedure('public.enqueue_tpm_maintenance_notifications(timestamptz)') IS NOT NULL THEN
    PERFORM public.enqueue_tpm_maintenance_notifications();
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

  -- So reagenda quando a funcao conseguiria disparar (url + segredo presentes), igual a G13.
  -- Senao avisa e deixa o job atual como esta.
  BEGIN
    SELECT coalesce(app_private.functions_base_url(), '') <> ''
       AND EXISTS (SELECT 1 FROM app_private.runtime_config rc
                    WHERE rc.key = 'cron_secret' AND coalesce(rc.value, '') <> '')
      INTO v_pronto;
  EXCEPTION WHEN others THEN
    v_pronto := false;
  END;

  IF NOT v_pronto THEN
    RAISE WARNING 'url/cron_secret ausentes — job de notificacao TPM mantido como esta';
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
