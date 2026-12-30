CREATE OR REPLACE FUNCTION public.check_tpm_schedules_notifications()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'app_private', 'pg_temp'
AS $function$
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
$function$
