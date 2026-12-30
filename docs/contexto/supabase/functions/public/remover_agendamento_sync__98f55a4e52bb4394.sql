CREATE OR REPLACE FUNCTION public.remover_agendamento_sync(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_integracao text;
begin
  if not public.has_any_active_role() then
    raise exception 'Sem permissao para remover agendamento.' using errcode = '42501';
  end if;

  delete from public.sync_agendamentos where id = p_id
  returning integracao into v_integracao;
  if v_integracao is null then
    return false;
  end if;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if exists (select 1 from cron.job where jobname = 'sync-' || v_integracao) then
      perform cron.unschedule('sync-' || v_integracao);
    end if;
  end if;
  return true;
end;
$function$
