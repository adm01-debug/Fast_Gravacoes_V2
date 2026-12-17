CREATE OR REPLACE FUNCTION public.fast_evento_perda_registrada()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  perform public.enfileirar_webhook('perda.registrada', jsonb_build_object(
    'evento', 'perda.registrada',
    'perda_id', NEW.id,
    'job_id', NEW.job_id,
    'tipo', NEW.loss_type,
    'quantidade', NEW.quantity,
    'operador_id', NEW.operator_id,
    'turno', NEW.shift,
    'quando', coalesce(NEW.created_at, now())
  ));
  return NEW;
end;
$function$
