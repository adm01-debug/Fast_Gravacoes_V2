-- Etapa 100: troca o upsert parcial de ordenacao do Kanban por atualizacao
-- por identificador.
--
-- Causa raiz: useKanbanDragDrop montava { id, sort_order, updated_at } e
-- chamava supabase.from('jobs').upsert(..., { onConflict: 'id' }). O PostgREST
-- traduz isso para INSERT ... ON CONFLICT, e o PostgreSQL valida as restricoes
-- NOT NULL de jobs (order_number, client, product, quantity, technique_id)
-- sobre a tupla candidata ANTES de resolver o conflito: a reordenacao inteira
-- era recusada com 23502.
--
-- A funcao abaixo so atualiza linhas existentes, numa transacao, e recusa o
-- lote se alguma OS saiu do alcance do usuario (RLS) ou foi removida.
-- SECURITY INVOKER preserva as policies de UPDATE de public.jobs.

create or replace function public.apply_job_sort_order(p_order jsonb)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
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
$$;

comment on function public.apply_job_sort_order(jsonb) is
  'Etapa 100: atualiza sort_order das OS do Kanban por identificador, sem upsert.';

revoke all on function public.apply_job_sort_order(jsonb) from public, anon;
grant execute on function public.apply_job_sort_order(jsonb) to authenticated;
