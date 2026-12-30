CREATE OR REPLACE FUNCTION public.validate_job_technical_sheet()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_technique text;
  v_active boolean;
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.technique_id IS DISTINCT FROM OLD.technique_id
     AND NEW.technical_sheet_id IS NOT DISTINCT FROM OLD.technical_sheet_id THEN
    NEW.technical_sheet_id := NULL;
  END IF;

  IF NEW.technical_sheet_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT ts.technique_id, ts.is_active
    INTO v_technique, v_active
    FROM public.technical_sheets ts
   WHERE ts.id = NEW.technical_sheet_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ficha técnica não encontrada.' USING ERRCODE = '23503';
  END IF;

  IF v_technique IS DISTINCT FROM NEW.technique_id THEN
    RAISE EXCEPTION 'A ficha técnica é de outra técnica (%), não da técnica da OS (%).',
      v_technique, NEW.technique_id
      USING ERRCODE = '23514';
  END IF;

  IF NOT v_active
     AND (TG_OP = 'INSERT' OR NEW.technical_sheet_id IS DISTINCT FROM OLD.technical_sheet_id) THEN
    RAISE EXCEPTION 'A ficha técnica está desativada e não pode ser ligada à OS.'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$function$
