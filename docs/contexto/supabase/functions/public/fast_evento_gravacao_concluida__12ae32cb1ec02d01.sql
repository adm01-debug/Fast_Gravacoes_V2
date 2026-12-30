CREATE OR REPLACE FUNCTION public.fast_evento_gravacao_concluida()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if NEW.status = 'finished' and OLD.status is distinct from 'finished' then
    perform public.enfileirar_webhook('gravacao.concluida', jsonb_build_object(
      'evento', 'gravacao.concluida',
      'job_id', NEW.id,
      'ordem', NEW.order_number,
      'produto', NEW.product,
      'tecnica_id', NEW.technique_id,
      'quantidade', NEW.quantity,
      'produzido', NEW.produced_quantity,
      'perdido', NEW.lost_pieces,
      'reposicao_de', NEW.parent_job_id,
      'concluido_em', coalesce(NEW.actual_end_time, now())
    ));
  end if;
  return NEW;
end;
$function$
