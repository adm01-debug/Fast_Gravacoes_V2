CREATE OR REPLACE FUNCTION public.apply_job_sort_order(p_order jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_expected integer;
  v_updated integer := 0;
begin
  if p_order is null or jsonb_typeof(p_order) <> 'array' or jsonb_array_length(p_order) = 0 then
    return 0;
  end if;

  select count(distinct (item ->> 'job_id')::uuid) into v_expected
    from jsonb_array_elements(p_order) as item;

  update public.jobs j
     set sort_order = item.sort_order,
         updated_at = now()
    from (
      select (e ->> 'job_id')::uuid as id,
             (e ->> 'sort_order')::integer as sort_order
        from jsonb_array_elements(p_order) as e
    ) as item
   where j.id = item.id;

  get diagnostics v_updated = row_count;

  if v_updated <> v_expected then
    raise exception using
      errcode = 'insufficient_privilege',
      message = format('Nao foi possivel reordenar todos os cards (%s de %s atualizados).', v_updated, v_expected),
      hint = 'Verifique permissao de edicao das OS e se elas ainda existem.';
  end if;

  return v_updated;
end;
$function$
