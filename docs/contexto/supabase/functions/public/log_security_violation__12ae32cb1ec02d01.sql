CREATE OR REPLACE FUNCTION public.log_security_violation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  BEGIN
    INSERT INTO public.security_events (event_type, severity, user_id, details)
    VALUES (
      'RLS_VIOLATION',
      'high',
      CASE WHEN EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_uid) THEN v_uid END,
      jsonb_build_object(
        'operation', TG_OP,
        'table', TG_TABLE_NAME,
        'role', auth.role(),
        'user_id', v_uid
      )
    );
  EXCEPTION WHEN others THEN
    -- O vigia nunca pode derrubar a escrita que ele audita.
    RAISE WARNING 'log_security_violation falhou em %: %', TG_TABLE_NAME, SQLERRM;
  END;
  RETURN NULL;
END;
$function$
