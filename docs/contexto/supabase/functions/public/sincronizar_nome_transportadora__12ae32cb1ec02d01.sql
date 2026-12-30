CREATE OR REPLACE FUNCTION public.sincronizar_nome_transportadora()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.origem <> 'singu_empresas' THEN
    RETURN NEW;
  END IF;

  UPDATE public.shipping_providers
     SET name = coalesce(NEW.nome, name),
         updated_at = now()
   WHERE id_origem = NEW.id;

  RETURN NEW;
END;
$function$
