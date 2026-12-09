CREATE OR REPLACE FUNCTION public.tocar_updated_at_webhook()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  NEW.updated_at := now();
  return NEW;
end;
$function$
