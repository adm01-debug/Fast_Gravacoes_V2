CREATE OR REPLACE FUNCTION public.log_security_violation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  BEGIN
    INSERT INTO public.security_events (event_type, description, metadata)
    VALUES (
      'RLS_VIOLATION',
      'Operacao auditada na tabela ' || TG_TABLE_NAME,
      jsonb_build_object('user_id', auth.uid(), 'operation', TG_OP, 'table', TG_TABLE_NAME)
    );
  EXCEPTION WHEN others THEN
    RAISE WARNING 'log_security_violation falhou em %: %', TG_TABLE_NAME, SQLERRM;
  END;
  RETURN NULL;
END;
$function$
