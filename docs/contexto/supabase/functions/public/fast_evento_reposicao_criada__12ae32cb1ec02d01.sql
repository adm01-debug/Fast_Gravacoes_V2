CREATE OR REPLACE FUNCTION public.fast_evento_reposicao_criada()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if NEW.parent_job_id is not null then
    perform public.enfileirar_webhook('reposicao.criada', jsonb_build_object(
      'evento', 'reposicao.criada',
      'job_id', NEW.id,
      'reposicao_de', NEW.parent_job_id,
      'ordem', NEW.order_number,
      'quantidade', NEW.quantity,
      'produto', NEW.product,
      'motivo', NEW.rework_reason,
      'quando', coalesce(NEW.created_at, now())
    ));
  end if;
  return NEW;
end;
$function$
