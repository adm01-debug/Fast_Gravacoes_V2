CREATE OR REPLACE FUNCTION public.notificar_webhook_status_job()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if NEW.status is distinct from OLD.status then
    perform public.enfileirar_webhook('job.status_changed', jsonb_build_object(
      'evento', 'job.status_changed',
      'job_id', NEW.id,
      'ordem', NEW.order_number,
      'de', OLD.status,
      'para', NEW.status,
      'quando', now()
    ));
  end if;
  return NEW;
end;
$function$
