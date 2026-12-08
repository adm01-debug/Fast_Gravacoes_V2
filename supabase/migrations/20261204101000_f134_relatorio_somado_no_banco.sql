-- ---------------------------------------------------------------------------
-- Etapa 134 (EDG-11) - o relatorio por e-mail e somado no banco.
--
-- `send-email-report` lia `jobs` do PostgREST sem paginacao e somava em
-- memoria. O PostgREST corta em `max_rows` (1000 no projeto), entao acima
-- disso o relatorio saia calculado sobre uma fatia e era apresentado como
-- total. A funcao abaixo devolve os totais ja somados pelo Postgres: o
-- resultado e sempre do periodo inteiro, independente do numero de OS.
--
-- Mesmo predicado de antes: `created_at` entre inicio e fim (inclusivos),
-- filtros opcionais por tecnica e por maquina. `search_path` vazio e nomes
-- qualificados, como manda o padrao das outras funcoes do projeto.
-- Reverter = voltar a consulta antiga na edge function (a funcao fica inerte).
-- ---------------------------------------------------------------------------

create or replace function public.jobs_production_report(
  p_start timestamptz,
  p_end timestamptz,
  p_technique_ids text[] default null,
  p_machine_ids uuid[] default null
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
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
$$;

comment on function public.jobs_production_report(timestamptz, timestamptz, text[], uuid[]) is
  'Etapa 134: totais do relatorio por e-mail somados no banco (PostgREST corta em max_rows).';

revoke all on function public.jobs_production_report(timestamptz, timestamptz, text[], uuid[]) from public, anon;
grant execute on function public.jobs_production_report(timestamptz, timestamptz, text[], uuid[]) to authenticated, service_role;