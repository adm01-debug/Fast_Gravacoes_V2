CREATE OR REPLACE FUNCTION public.fp_exigir_aprovacao_para_concluir()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if NEW.status = 'finished' and OLD.status is distinct from 'finished'
     and not exists (
       select 1 from public.first_piece_approvals
        where job_id = NEW.id and status = 'aprovada'
     ) then
    raise exception 'FAST[17]: OS % nao pode ser concluida antes da aprovacao da primeira peca',
      coalesce(NEW.order_number, NEW.id::text) using errcode = '23514';
  end if;
  return NEW;
end;
$function$
