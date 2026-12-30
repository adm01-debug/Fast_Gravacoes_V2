CREATE OR REPLACE FUNCTION public.jobs_production_report(p_start timestamp with time zone, p_end timestamp with time zone, p_technique_ids text[] DEFAULT NULL::text[], p_machine_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with base as (
    select j.status,
           j.quantity,
           j.produced_quantity,
           j.lost_pieces,
           coalesce(t.short_name, t.name, 'Sem tecnica') as technique
      from public.jobs j
      left join public.techniques t on t.id = j.technique_id
     where j.created_at >= p_start
       and j.created_at <= p_end
       and (p_technique_ids is null or j.technique_id = any (p_technique_ids))
       and (p_machine_ids is null or j.machine_id = any (p_machine_ids))
  ),
  totais as (
    select count(*)::int                                          as total_jobs,
           count(*) filter (where status = 'finished')::int        as completed,
           count(*) filter (where status = 'production')::int      as in_progress,
           count(*) filter (where status = 'delayed')::int         as delayed,
           coalesce(sum(produced_quantity), 0)::bigint             as total_produced,
           coalesce(sum(quantity), 0)::bigint                      as total_planned,
           coalesce(sum(lost_pieces), 0)::bigint                   as total_lost
      from base
  ),
  por_tecnica as (
    select technique,
           count(*)::int                              as jobs,
           coalesce(sum(produced_quantity), 0)::bigint as produced,
           coalesce(sum(lost_pieces), 0)::bigint       as lost
      from base
     group by technique
     order by 2 desc, 1
  )
  select jsonb_build_object(
    'stats', (select to_jsonb(totais) from totais),
    'by_technique', coalesce((select jsonb_agg(to_jsonb(por_tecnica)) from por_tecnica), '[]'::jsonb)
  );
$function$
