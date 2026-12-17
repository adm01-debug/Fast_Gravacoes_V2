CREATE OR REPLACE FUNCTION public.fast_evento_manuseio_concluido()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if NEW.completed_at is not null and OLD.completed_at is null then
    perform public.enfileirar_webhook('manuseio.concluido', jsonb_build_object(
      'evento', 'manuseio.concluido',
      'job_id', NEW.job_id,
      'status', NEW.status,
      'recebido', NEW.received_quantity,
      'aprovado', NEW.approved_quantity,
      'reprovado', NEW.rejected_quantity,
      'volumes', NEW.packages_count,
      'peso_kg', NEW.total_weight_kg,
      'concluido_em', NEW.completed_at
    ));
  end if;
  return NEW;
end;
$function$
