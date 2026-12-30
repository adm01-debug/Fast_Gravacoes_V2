CREATE OR REPLACE FUNCTION public.fp_validar_decisao_primeira_peca()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if NEW.status is not distinct from OLD.status then
    -- fora da decisao, o registro e imutavel
    NEW.job_id := OLD.job_id;
    NEW.fotos := OLD.fotos;
    NEW.observacao := OLD.observacao;
    NEW.registrado_por := OLD.registrado_por;
    NEW.registrado_em := OLD.registrado_em;
    NEW.decidido_por := OLD.decidido_por;
    NEW.decidido_em := OLD.decidido_em;
    NEW.motivo_reprovacao := OLD.motivo_reprovacao;
    return NEW;
  end if;

  if OLD.status <> 'pendente' then
    raise exception 'FAST[17]: primeira peca % ja foi decidida', OLD.id using errcode = '23514';
  end if;
  if NEW.status not in ('aprovada', 'reprovada') then
    raise exception 'FAST[17]: decisao invalida (%) -- use aprovada ou reprovada', NEW.status
      using errcode = '23514';
  end if;
  if NEW.status = 'reprovada' and length(btrim(coalesce(NEW.motivo_reprovacao, ''))) = 0 then
    raise exception 'FAST[17]: reprovar a primeira peca exige o motivo'
      using errcode = '23514';
  end if;

  NEW.decidido_por := coalesce(auth.uid(), NEW.decidido_por);
  NEW.decidido_em := coalesce(NEW.decidido_em, now());
  if NEW.status = 'aprovada' then
    NEW.motivo_reprovacao := null;
  end if;
  return NEW;
end;
$function$
