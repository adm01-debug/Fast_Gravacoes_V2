CREATE OR REPLACE FUNCTION public.trg_lot_movements_performed_by()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF TG_OP = 'INSERT' AND v_uid IS NOT NULL THEN
    NEW.performed_by := COALESCE(NEW.performed_by, v_uid);
    IF NEW.performed_by_name IS NULL THEN
      SELECT COALESCE(p.full_name, u.email)
        INTO NEW.performed_by_name
        FROM auth.users u
        LEFT JOIN public.profiles p ON p.id = u.id
       WHERE u.id = v_uid;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$
