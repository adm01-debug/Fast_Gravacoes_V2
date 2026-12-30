-- ============================================================================
-- FAST[17] -- primeira peca com foto e aprovacao, lote so depois dela,
-- e os eventos de negocio de gravacao, manuseio, perda e reposicao.
-- ============================================================================
-- O que faltava (TAREFA 207 do mural, etapas 7 e 8 da
-- ESPEC-POLITICA-DE-PRAZO-DE-ENTREGA):
--   * o operador registrava a producao (ProductionRegistrationModal) e o
--     sistema deixava concluir a OS sem nenhuma primeira peca aprovada;
--   * nada avisava o resto do ecossistema quando a gravacao terminava, quando
--     o manuseio terminava, quando peca se perdia ou quando nascia a reposicao.
-- Decisoes:
--   * a primeira peca e uma tabela propria (historico de tentativas), com foto
--     obrigatoria. Aprovacao/ reprovacao e da coordenacao (role coordinator ou
--     manager), nunca do proprio operador que registrou.
--   * a OS so fecha (`jobs.status = 'finished'`) com primeira peca aprovada.
--     Como o lote roda dentro da producao, essa e a trava que impede "fechar o
--     lote" sem a peca aprovada -- sem bloquear o inicio do trabalho.
--   * os eventos entram na fila de webhooks que ja existe
--     (`enfileirar_webhook` + `webhook_endpoints.eventos` + `webhook-dispatch`).
--     Nao criamos barramento novo: o cliente assina o evento que lhe interessa.
-- ============================================================================

create table if not exists public.first_piece_approvals (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  fotos text[] not null,
  observacao text,
  status text not null default 'pendente',
  registrado_por uuid references auth.users(id) on delete set null,
  registrado_em timestamptz not null default now(),
  decidido_por uuid references auth.users(id) on delete set null,
  decidido_em timestamptz,
  motivo_reprovacao text,
  constraint first_piece_approvals_status_valido
    check (status in ('pendente', 'aprovada', 'reprovada')),
  constraint first_piece_approvals_fotos_obrigatorias
    check (cardinality(fotos) between 1 and 6),
  constraint first_piece_approvals_decisao_coerente check (
    (status = 'pendente' and decidido_por is null and decidido_em is null)
    or (status = 'aprovada' and decidido_por is not null and decidido_em is not null)
    or (status = 'reprovada' and decidido_por is not null and decidido_em is not null
        and length(btrim(coalesce(motivo_reprovacao, ''))) > 0)
  )
);

comment on table public.first_piece_approvals is
  'FAST[17]: primeira peca de cada OS. Foto obrigatoria (1 a 6); so a peca aprovada libera o fechamento da gravacao e o lote. Reprovacao exige motivo e nova peca.';
comment on column public.first_piece_approvals.fotos is
  'URLs publicas (bucket de fotos de producao) da primeira peca -- no minimo uma.';

create index if not exists first_piece_approvals_job_idx
  on public.first_piece_approvals (job_id, registrado_em desc);
create unique index if not exists first_piece_approvals_uma_aprovada_por_job
  on public.first_piece_approvals (job_id) where status = 'aprovada';

grant select, insert, update on public.first_piece_approvals to authenticated;
grant all on public.first_piece_approvals to service_role;

alter table public.first_piece_approvals enable row level security;

drop policy if exists "Perfis ativos leem primeira peca" on public.first_piece_approvals;
create policy "Perfis ativos leem primeira peca"
  on public.first_piece_approvals for select to authenticated
  using (public.has_any_active_role());

drop policy if exists "Perfis ativos registram primeira peca" on public.first_piece_approvals;
create policy "Perfis ativos registram primeira peca"
  on public.first_piece_approvals for insert to authenticated
  with check (
    public.has_any_active_role()
    and registrado_por = auth.uid()
    and status = 'pendente'
  );

drop policy if exists "Coordenacao decide primeira peca" on public.first_piece_approvals;
create policy "Coordenacao decide primeira peca"
  on public.first_piece_approvals for update to authenticated
  using (public.has_role(auth.uid(), 'coordinator') or public.has_role(auth.uid(), 'manager'))
  with check (public.has_role(auth.uid(), 'coordinator') or public.has_role(auth.uid(), 'manager'));

-- ------------------------------------------------ registro (sempre pendente)
create or replace function public.fp_validar_registro_primeira_peca()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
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
$fn$;

revoke all on function public.fp_validar_registro_primeira_peca() from public, anon, authenticated;

drop trigger if exists trg_fp_validar_registro on public.first_piece_approvals;
create trigger trg_fp_validar_registro
  before insert on public.first_piece_approvals
  for each row execute function public.fp_validar_registro_primeira_peca();

-- ---------------------------------------------------- decisao (uma vez so)
create or replace function public.fp_validar_decisao_primeira_peca()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  if NEW.status is not distinct from OLD.status then
    -- fora da decisao, o registro e imutavel
    NEW.job_id := OLD.job_id;
    NEW.fotos := OLD.fotos;
    NEW.observacao := OLD.observacao;
    NEW.registrado_por := OLD.registrado_por;
    NEW.registrado_em := OLD.registrado_em;
    NEW.decidido_por := OLD.decidido_por;
    NEW.decidido_em := OLD.decidido_em;
    NEW.motivo_reprovacao := OLD.motivo_reprovacao;
    return NEW;
  end if;

  if OLD.status <> 'pendente' then
    raise exception 'FAST[17]: primeira peca % ja foi decidida', OLD.id using errcode = '23514';
  end if;
  if NEW.status not in ('aprovada', 'reprovada') then
    raise exception 'FAST[17]: decisao invalida (%) -- use aprovada ou reprovada', NEW.status
      using errcode = '23514';
  end if;
  if NEW.status = 'reprovada' and length(btrim(coalesce(NEW.motivo_reprovacao, ''))) = 0 then
    raise exception 'FAST[17]: reprovar a primeira peca exige o motivo'
      using errcode = '23514';
  end if;

  NEW.decidido_por := coalesce(auth.uid(), NEW.decidido_por);
  NEW.decidido_em := coalesce(NEW.decidido_em, now());
  if NEW.status = 'aprovada' then
    NEW.motivo_reprovacao := null;
  end if;
  return NEW;
end;
$fn$;

revoke all on function public.fp_validar_decisao_primeira_peca() from public, anon, authenticated;

drop trigger if exists trg_fp_validar_decisao on public.first_piece_approvals;
create trigger trg_fp_validar_decisao
  before update on public.first_piece_approvals
  for each row execute function public.fp_validar_decisao_primeira_peca();

-- ------------------------------------ a gravacao nao fecha sem peca aprovada
create or replace function public.fp_exigir_aprovacao_para_concluir()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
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
$fn$;

revoke all on function public.fp_exigir_aprovacao_para_concluir() from public, anon, authenticated;

drop trigger if exists trg_fp_exigir_aprovacao_para_concluir on public.jobs;
create trigger trg_fp_exigir_aprovacao_para_concluir
  before update on public.jobs
  for each row execute function public.fp_exigir_aprovacao_para_concluir();

-- ------------------------------------------------------------ eventos
create or replace function public.fp_evento_primeira_peca()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_evento text;
begin
  if TG_OP = 'INSERT' then
    perform public.enfileirar_webhook('primeira_peca.registrada', jsonb_build_object(
      'evento', 'primeira_peca.registrada',
      'primeira_peca_id', NEW.id,
      'job_id', NEW.job_id,
      'fotos', NEW.fotos,
      'registrado_por', NEW.registrado_por,
      'quando', NEW.registrado_em
    ));
    return NEW;
  end if;

  if NEW.status is distinct from OLD.status then
    v_evento := case NEW.status
      when 'aprovada' then 'primeira_peca.aprovada'
      else 'primeira_peca.reprovada'
    end;
    perform public.enfileirar_webhook(v_evento, jsonb_build_object(
      'evento', v_evento,
      'primeira_peca_id', NEW.id,
      'job_id', NEW.job_id,
      'status', NEW.status,
      'motivo_reprovacao', NEW.motivo_reprovacao,
      'decidido_por', NEW.decidido_por,
      'quando', NEW.decidido_em
    ));
  end if;
  return NEW;
end;
$fn$;

revoke all on function public.fp_evento_primeira_peca() from public, anon, authenticated;

drop trigger if exists trg_fp_evento_registro on public.first_piece_approvals;
create trigger trg_fp_evento_registro
  after insert on public.first_piece_approvals
  for each row execute function public.fp_evento_primeira_peca();

drop trigger if exists trg_fp_evento_decisao on public.first_piece_approvals;
create trigger trg_fp_evento_decisao
  after update on public.first_piece_approvals
  for each row execute function public.fp_evento_primeira_peca();

-- gravacao.concluida -- a OS entrou em finished
create or replace function public.fast_evento_gravacao_concluida()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  if NEW.status = 'finished' and OLD.status is distinct from 'finished' then
    perform public.enfileirar_webhook('gravacao.concluida', jsonb_build_object(
      'evento', 'gravacao.concluida',
      'job_id', NEW.id,
      'ordem', NEW.order_number,
      'produto', NEW.product,
      'tecnica_id', NEW.technique_id,
      'quantidade', NEW.quantity,
      'produzido', NEW.produced_quantity,
      'perdido', NEW.lost_pieces,
      'reposicao_de', NEW.parent_job_id,
      'concluido_em', coalesce(NEW.actual_end_time, now())
    ));
  end if;
  return NEW;
end;
$fn$;

revoke all on function public.fast_evento_gravacao_concluida() from public, anon, authenticated;

drop trigger if exists trg_fast_evento_gravacao_concluida on public.jobs;
create trigger trg_fast_evento_gravacao_concluida
  after update on public.jobs
  for each row execute function public.fast_evento_gravacao_concluida();

-- manuseio.concluido -- a embalagem foi concluida
create or replace function public.fast_evento_manuseio_concluido()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  if NEW.completed_at is not null and OLD.completed_at is null then
    perform public.enfileirar_webhook('manuseio.concluido', jsonb_build_object(
      'evento', 'manuseio.concluido',
      'job_id', NEW.job_id,
      'status', NEW.status,
      'recebido', NEW.received_quantity,
      'aprovado', NEW.approved_quantity,
      'reprovado', NEW.rejected_quantity,
      'volumes', NEW.packages_count,
      'peso_kg', NEW.total_weight_kg,
      'concluido_em', NEW.completed_at
    ));
  end if;
  return NEW;
end;
$fn$;

revoke all on function public.fast_evento_manuseio_concluido() from public, anon, authenticated;

drop trigger if exists trg_fast_evento_manuseio_concluido on public.packaging_tasks;
create trigger trg_fast_evento_manuseio_concluido
  after update on public.packaging_tasks
  for each row execute function public.fast_evento_manuseio_concluido();

-- perda.registrada -- peca perdida na gravacao
create or replace function public.fast_evento_perda_registrada()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  perform public.enfileirar_webhook('perda.registrada', jsonb_build_object(
    'evento', 'perda.registrada',
    'perda_id', NEW.id,
    'job_id', NEW.job_id,
    'tipo', NEW.loss_type,
    'quantidade', NEW.quantity,
    'operador_id', NEW.operator_id,
    'turno', NEW.shift,
    'quando', coalesce(NEW.created_at, now())
  ));
  return NEW;
end;
$fn$;

revoke all on function public.fast_evento_perda_registrada() from public, anon, authenticated;

drop trigger if exists trg_fast_evento_perda_registrada on public.production_losses;
create trigger trg_fast_evento_perda_registrada
  after insert on public.production_losses
  for each row execute function public.fast_evento_perda_registrada();

-- reposicao.criada -- nasceu uma OS de reposicao (parent_job_id)
create or replace function public.fast_evento_reposicao_criada()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  if NEW.parent_job_id is not null then
    perform public.enfileirar_webhook('reposicao.criada', jsonb_build_object(
      'evento', 'reposicao.criada',
      'job_id', NEW.id,
      'reposicao_de', NEW.parent_job_id,
      'ordem', NEW.order_number,
      'quantidade', NEW.quantity,
      'produto', NEW.product,
      'motivo', NEW.rework_reason,
      'quando', coalesce(NEW.created_at, now())
    ));
  end if;
  return NEW;
end;
$fn$;

revoke all on function public.fast_evento_reposicao_criada() from public, anon, authenticated;

drop trigger if exists trg_fast_evento_reposicao_criada on public.jobs;
create trigger trg_fast_evento_reposicao_criada
  after insert on public.jobs
  for each row execute function public.fast_evento_reposicao_criada();
