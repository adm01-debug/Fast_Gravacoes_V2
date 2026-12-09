CREATE OR REPLACE FUNCTION public.validate_job_external_ref_imutavel()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid  uuid := auth.uid();
  v_role text := coalesce(auth.role(), '');
  v_admin boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF v_role IN ('service_role', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  v_admin := app_private.has_role(v_uid, 'admin'::app_role);

  IF TG_OP = 'INSERT' THEN
    IF NEW.external_ref IS NOT NULL AND NOT v_admin THEN
      RAISE EXCEPTION 'external_ref e reservado a integracao externa'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.external_ref IS DISTINCT FROM OLD.external_ref AND NOT v_admin THEN
    RAISE EXCEPTION 'external_ref e imutavel (chave de idempotencia da integracao)'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$
