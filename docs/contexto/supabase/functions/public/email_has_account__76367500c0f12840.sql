CREATE OR REPLACE FUNCTION public.email_has_account(p_email text)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
    SELECT EXISTS (
        SELECT 1 FROM auth.users u WHERE lower(u.email) = lower(btrim(p_email))
    );
$function$
