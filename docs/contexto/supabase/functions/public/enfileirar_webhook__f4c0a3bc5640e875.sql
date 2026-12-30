CREATE OR REPLACE FUNCTION public.enfileirar_webhook(p_evento text, p_payload jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_qtd integer := 0;
begin
  insert into public.webhook_deliveries (endpoint_id, evento, payload)
  select e.id, p_evento, p_payload
    from public.webhook_endpoints e
   where e.ativo
     and p_evento = any (e.eventos);
  get diagnostics v_qtd = row_count;
  return v_qtd;
end;
$function$
