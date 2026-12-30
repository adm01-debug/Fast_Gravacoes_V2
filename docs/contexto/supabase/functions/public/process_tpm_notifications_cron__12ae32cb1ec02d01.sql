CREATE OR REPLACE FUNCTION public.process_tpm_notifications_cron()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'app_private', 'pg_temp'
AS $function$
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
$function$
