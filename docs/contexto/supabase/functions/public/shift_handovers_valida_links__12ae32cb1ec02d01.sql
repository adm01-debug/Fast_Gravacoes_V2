CREATE OR REPLACE FUNCTION public.shift_handovers_valida_links()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.context_links IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM unnest(NEW.context_links) AS l
      WHERE l !~ '^/(jobs|cadastro/jobs|packaging|machines|kanban|shift-handover|operators)(/|$)'
    ) THEN
      RAISE EXCEPTION 'Link de contexto invalido: use um caminho interno começando com /jobs, /packaging, /machines, /kanban, /shift-handover ou /operators'
        USING ERRCODE = '22023';
    END IF;
    -- Deduplica e descarta vazio no mesmo passo.
    SELECT coalesce(array_agg(DISTINCT l ORDER BY l), '{}')
      INTO NEW.context_links
      FROM unnest(NEW.context_links) AS l
     WHERE length(trim(l)) > 0;
  END IF;
  RETURN NEW;
END;
$function$
