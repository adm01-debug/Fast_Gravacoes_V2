CREATE OR REPLACE FUNCTION public.fp_evento_primeira_peca()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_evento text;
begin
  if TG_OP = 'INSERT' then
    perform public.enfileirar_webhook('primeira_peca.registrada', jsonb_build_object(
      'evento', 'primeira_peca.registrada',
      'primeira_peca_id', NEW.id,
      'job_id', NEW.job_id,
      'fotos', NEW.fotos,
      'registrado_por', NEW.registrado_por,
      'quando', NEW.registrado_em
    ));
    return NEW;
  end if;

  if NEW.status is distinct from OLD.status then
    v_evento := case NEW.status
      when 'aprovada' then 'primeira_peca.aprovada'
      else 'primeira_peca.reprovada'
    end;
    perform public.enfileirar_webhook(v_evento, jsonb_build_object(
      'evento', v_evento,
      'primeira_peca_id', NEW.id,
      'job_id', NEW.job_id,
      'status', NEW.status,
      'motivo_reprovacao', NEW.motivo_reprovacao,
      'decidido_por', NEW.decidido_por,
      'quando', NEW.decidido_em
    ));
  end if;
  return NEW;
end;
$function$
