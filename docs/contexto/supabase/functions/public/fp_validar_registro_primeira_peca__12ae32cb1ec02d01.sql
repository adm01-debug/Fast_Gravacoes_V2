CREATE OR REPLACE FUNCTION public.fp_validar_registro_primeira_peca()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_status text;
  v_aberta integer;
begin
  if cardinality(coalesce(NEW.fotos, '{}')) < 1 then
    raise exception 'FAST[17]: a primeira peca exige pelo menos uma foto'
      using errcode = '23514';
  end if;

  select status into v_status from public.jobs where id = NEW.job_id;
  if v_status is null then
    raise exception 'FAST[17]: OS % nao encontrada', NEW.job_id using errcode = '23503';
  end if;
  if v_status in ('finished', 'cancelled') then
    raise exception 'FAST[17]: OS % ja esta % -- nao aceita nova primeira peca', NEW.job_id, v_status
      using errcode = '23514';
  end if;

  select count(*) into v_aberta
    from public.first_piece_approvals
   where job_id = NEW.job_id and status in ('pendente', 'aprovada');
  if v_aberta > 0 then
    raise exception 'FAST[17]: OS % ja tem primeira peca pendente ou aprovada', NEW.job_id
      using errcode = '23505';
  end if;

  NEW.status := 'pendente';
  NEW.decidido_por := null;
  NEW.decidido_em := null;
  NEW.motivo_reprovacao := null;
  NEW.registrado_em := coalesce(NEW.registrado_em, now());
  NEW.registrado_por := coalesce(NEW.registrado_por, auth.uid());
  return NEW;
end;
$function$
