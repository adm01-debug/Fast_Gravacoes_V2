CREATE OR REPLACE FUNCTION public.registrar_entrega_webhook(p_delivery_id uuid, p_status_code integer, p_erro text DEFAULT NULL::text, p_max_tentativas integer DEFAULT 5)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_tentativas integer;
  v_status text;
begin
  select tentativas into v_tentativas
    from public.webhook_deliveries where id = p_delivery_id for update;
  if not found then
    return 'inexistente';
  end if;
  v_tentativas := coalesce(v_tentativas, 0) + 1;

  if p_erro is null and p_status_code between 200 and 299 then
    update public.webhook_deliveries
       set status = 'entregue', tentativas = v_tentativas,
           status_code = p_status_code, ultimo_erro = null,
           entregue_em = now()
     where id = p_delivery_id;
    return 'entregue';
  end if;

  -- Espera crescente (1, 2, 4, 8, 16 min) ate o limite de tentativas.
  if v_tentativas >= p_max_tentativas then
    v_status := 'falhou';
  else
    v_status := 'tentando';
  end if;

  update public.webhook_deliveries
     set status = v_status, tentativas = v_tentativas,
         status_code = p_status_code,
         ultimo_erro = left(coalesce(p_erro, 'HTTP ' || p_status_code), 500),
         proxima_tentativa = now() + (power(2, least(v_tentativas, 5)) || ' minutes')::interval
   where id = p_delivery_id;
  return v_status;
end;
$function$
