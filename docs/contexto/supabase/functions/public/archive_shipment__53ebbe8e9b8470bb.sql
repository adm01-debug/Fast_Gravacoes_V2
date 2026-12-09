CREATE OR REPLACE FUNCTION public.archive_shipment(p_shipment_id uuid, p_archived boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Não autenticado';
  end if;

  if not (
    public.has_role(v_uid, 'coordinator')
    or public.has_role(v_uid, 'manager')
    or public.has_role(v_uid, 'admin')
  ) then
    raise exception 'Sem permissão para arquivar envio';
  end if;

  update public.shipments
     set archived_at = case when p_archived then now() else null end,
         archived_by = case when p_archived then v_uid else null end
   where id = p_shipment_id;

  if not found then
    raise exception 'Envio não encontrado';
  end if;
end;
$function$
