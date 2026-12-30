CREATE OR REPLACE FUNCTION public.check_backup_freshness()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_last timestamptz;
  v_age_days numeric;
  v_status text;
BEGIN
  IF to_regclass('public.backup_logs') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'backup_logs ausente');
  END IF;

  SELECT max(created_at) INTO v_last FROM public.backup_logs;
  v_age_days := CASE WHEN v_last IS NULL THEN NULL
                     ELSE round(extract(epoch FROM (now() - v_last)) / 3600 / 24, 2) END;
  v_status := CASE
    WHEN v_last IS NULL THEN 'sem_execucao'
    WHEN now() - v_last > interval '2 days' THEN 'atrasado'
    ELSE 'em_dia'
  END;

  RETURN jsonb_build_object(
    'ok', v_status = 'em_dia',
    'status', v_status,
    'ultimo_backup', v_last,
    'idade_dias', v_age_days
  );
END;
$function$
