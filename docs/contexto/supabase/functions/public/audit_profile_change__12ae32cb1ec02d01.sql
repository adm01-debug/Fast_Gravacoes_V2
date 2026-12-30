CREATE OR REPLACE FUNCTION public.audit_profile_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_nome_antes text;
  v_nome_depois text;
begin
  if old.full_name is distinct from new.full_name
     or old.avatar_url is distinct from new.avatar_url then
    v_nome_antes := old.full_name;
    v_nome_depois := new.full_name;

    insert into public.operator_status_audit (
      operator_id,
      operator_name,
      action,
      performed_by,
      performed_by_name,
      reason
    ) values (
      new.id,
      coalesce(v_nome_depois, v_nome_antes),
      'profile_updated',
      coalesce(auth.uid(), new.id),
      coalesce((select full_name from public.profiles where id = auth.uid()),
               (select full_name from public.profiles where id = new.id)),
      case
        when old.full_name is distinct from new.full_name then
          'Nome alterado de ' || coalesce(v_nome_antes, '(vazio)') ||
          ' para ' || coalesce(new.full_name, '(vazio)')
        else 'Foto de perfil alterada'
      end
    );
  end if;
  return new;
end;
$function$
