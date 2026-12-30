CREATE OR REPLACE FUNCTION public.update_shipment_status(p_shipment_id uuid, p_status text)
 RETURNS text
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select public.update_shipment_status(p_shipment_id, p_status, null)
$function$
