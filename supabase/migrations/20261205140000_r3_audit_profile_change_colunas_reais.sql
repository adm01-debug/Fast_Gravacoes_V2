-- R3 (auditoria 2026-11-28) -- renomear operador falhava no banco.
--
-- `audit_profile_change` foi escrita em 2026-05 esperando uma tabela com
-- `previous_data`, `new_data` e `changed_by`. A tabela que existe de fato veio
-- de `20251214122654` (o CREATE de 2026-05 usa IF NOT EXISTS, entao foi ele que
-- valeu) e tem `operator_name`, `action` com CHECK e `performed_by` NOT NULL.
-- Resultado: todo UPDATE de `full_name` ou `avatar_url` em `profiles` batia no
-- trigger e estourava "column previous_data of relation ... does not exist".
--
-- A tabela segue sendo de status do operador; a mudanca de perfil entra como
-- registro proprio, com `action` valida e o autor em `performed_by`. Nada e
-- apagado: as linhas antigas ficam como estao.

-- A acao 'profile_updated' precisa passar pelo CHECK existente.
do $r3$
declare
  v_check text;
begin
  select pg_get_constraintdef(c.oid)
    into v_check
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
   where t.relname = 'operator_status_audit'
     and c.contype = 'c'
     and pg_get_constraintdef(c.oid) like '%action%';

  if v_check is not null and v_check not like '%profile_updated%' then
    execute 'alter table public.operator_status_audit drop constraint ' ||
            (select quote_ident(conname)
               from pg_constraint c join pg_class t on t.oid = c.conrelid
              where t.relname = 'operator_status_audit'
                and c.contype = 'c'
                and pg_get_constraintdef(c.oid) like '%action%'
              limit 1);
    alter table public.operator_status_audit
      add constraint operator_status_audit_action_check
      check (action in ('activated', 'deactivated', 'removed', 'profile_updated'));
  end if;
end
$r3$;

create or replace function public.audit_profile_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

revoke all on function public.audit_profile_change() from public, anon, authenticated;

comment on function public.audit_profile_change() is
  'Registra troca de nome/foto do perfil em operator_status_audit. Corrige R3: a versao de 2026-05 gravava colunas que nao existem.';
