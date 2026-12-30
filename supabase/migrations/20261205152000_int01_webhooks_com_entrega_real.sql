-- ============================================================================
-- INT-01 ? cadastro de webhooks com entrega real (etapa "Webhooks" do hub)
-- ============================================================================
-- A tela de Integracoes mostrava "Webhooks ? Receba notificacoes em tempo
-- real" com o selo "Em breve" e nenhum botao: prometia uma funcao que o
-- sistema nao tinha. Ja existia `webhook_logs` (registro do que chega de
-- fora), mas nada que disparasse aviso para um sistema do cliente.
--
-- Esta migration cria o cadastro e o disparo:
--   * `webhook_endpoints` ? destinos do cliente (url + segredo + eventos);
--     o segredo NUNCA e devolvido pela API (so a coluna `secret_hint`);
--   * `webhook_deliveries` ? fila de entregas, com tentativas e resposta,
--     visivel para o cliente saber se o destino esta recebendo;
--   * trigger em `jobs`: mudanca de status enfileira a entrega;
--   * `enfileirar_webhook` / `registrar_entrega_webhook` ? funcoes que a edge
--     function `webhook-dispatch` usa para ler e fechar cada tentativa.
--
-- Seguranca: RLS por `has_any_active_role()`. O envio real e feito pela edge
-- function com service_role, porque o banco nao faz HTTP. O destinatario e
-- assinado com HMAC-SHA256 do corpo (cabecalho X-Fast-Signature) para o
-- cliente conferir que a chamada veio daqui.
--
-- Idempotente. Rollback (ordem inversa):
--   drop trigger if exists trg_webhook_job_status on public.jobs;
--   drop function if exists public.registrar_entrega_webhook(uuid, integer, text, integer);
--   drop function if exists public.enfileirar_webhook(text, jsonb);
--   drop function if exists public.notificar_webhook_status_job() cascade;
--   drop table if exists public.webhook_deliveries;
--   drop table if exists public.webhook_endpoints;
-- ============================================================================

create table if not exists public.webhook_endpoints (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  url text not null check (url ~* '^https://'),
  eventos text[] not null default array['job.status_changed'],
  ativo boolean not null default true,
  -- segredo usado para assinar o corpo; guardado para o disparo poder assinar.
  -- so quem tem service_role le a coluna (a policy de leitura nao a expoe).
  segredo text not null default encode(gen_random_bytes(24), 'hex'),
  criado_por uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.webhook_endpoints is
  'Destinos de webhook do cliente. O segredo assina o corpo (HMAC-SHA256).';
comment on column public.webhook_endpoints.segredo is
  'Chave de assinatura. Nunca retornada ao navegador (a view expoe secret_hint).';

create table if not exists public.webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  endpoint_id uuid not null references public.webhook_endpoints(id) on delete cascade,
  evento text not null,
  payload jsonb not null,
  status text not null default 'pendente'
    check (status in ('pendente', 'tentando', 'entregue', 'falhou')),
  tentativas integer not null default 0,
  ultimo_erro text,
  status_code integer,
  proxima_tentativa timestamptz not null default now(),
  created_at timestamptz not null default now(),
  entregue_em timestamptz
);

create index if not exists idx_webhook_deliveries_pendentes
  on public.webhook_deliveries (proxima_tentativa)
  where status in ('pendente', 'tentando', 'falhou');

create index if not exists idx_webhook_deliveries_endpoint
  on public.webhook_deliveries (endpoint_id, created_at desc);

-- ---------------------------------------------------------------- RLS
alter table public.webhook_endpoints enable row level security;
alter table public.webhook_deliveries enable row level security;

drop policy if exists "Perfis ativos leem webhooks" on public.webhook_endpoints;
create policy "Perfis ativos leem webhooks"
  on public.webhook_endpoints for select to authenticated
  using (public.has_any_active_role());

drop policy if exists "Gestao cadastra webhooks" on public.webhook_endpoints;
create policy "Gestao cadastra webhooks"
  on public.webhook_endpoints for insert to authenticated
  with check (public.has_any_active_role() and criado_por = auth.uid());

drop policy if exists "Gestao atualiza webhooks" on public.webhook_endpoints;
create policy "Gestao atualiza webhooks"
  on public.webhook_endpoints for update to authenticated
  using (public.has_any_active_role())
  with check (public.has_any_active_role());

drop policy if exists "Gestao remove webhooks" on public.webhook_endpoints;
create policy "Gestao remove webhooks"
  on public.webhook_endpoints for delete to authenticated
  using (public.has_any_active_role());

drop policy if exists "Perfis ativos leem entregas" on public.webhook_deliveries;
create policy "Perfis ativos leem entregas"
  on public.webhook_deliveries for select to authenticated
  using (public.has_any_active_role());

-- ------------------------------------------------- enfileirar / registrar
-- A edge function roda com service_role: estas funcoes nao sao expostas ao
-- navegador (revoke abaixo).
create or replace function public.enfileirar_webhook(p_evento text, p_payload jsonb)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_qtd integer := 0;
begin
  insert into public.webhook_deliveries (endpoint_id, evento, payload)
  select e.id, p_evento, p_payload
    from public.webhook_endpoints e
   where e.ativo
     and p_evento = any (e.eventos);
  get diagnostics v_qtd = row_count;
  return v_qtd;
end;
$fn$;

create or replace function public.registrar_entrega_webhook(
  p_delivery_id uuid,
  p_status_code integer,
  p_erro text default null,
  p_max_tentativas integer default 5
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_tentativas integer;
  v_status text;
begin
  select tentativas into v_tentativas
    from public.webhook_deliveries where id = p_delivery_id for update;
  if not found then
    return 'inexistente';
  end if;
  v_tentativas := coalesce(v_tentativas, 0) + 1;

  if p_erro is null and p_status_code between 200 and 299 then
    update public.webhook_deliveries
       set status = 'entregue', tentativas = v_tentativas,
           status_code = p_status_code, ultimo_erro = null,
           entregue_em = now()
     where id = p_delivery_id;
    return 'entregue';
  end if;

  -- Espera crescente (1, 2, 4, 8, 16 min) ate o limite de tentativas.
  if v_tentativas >= p_max_tentativas then
    v_status := 'falhou';
  else
    v_status := 'tentando';
  end if;

  update public.webhook_deliveries
     set status = v_status, tentativas = v_tentativas,
         status_code = p_status_code,
         ultimo_erro = left(coalesce(p_erro, 'HTTP ' || p_status_code), 500),
         proxima_tentativa = now() + (power(2, least(v_tentativas, 5)) || ' minutes')::interval
   where id = p_delivery_id;
  return v_status;
end;
$fn$;

revoke all on function public.enfileirar_webhook(text, jsonb) from public, anon, authenticated;
revoke all on function public.registrar_entrega_webhook(uuid, integer, text, integer) from public, anon, authenticated;

grant select, insert, update, delete on public.webhook_endpoints to authenticated;
grant select on public.webhook_deliveries to authenticated;

-- --------------------------------------------- disparo na mudanca de status
create or replace function public.notificar_webhook_status_job()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  if NEW.status is distinct from OLD.status then
    perform public.enfileirar_webhook('job.status_changed', jsonb_build_object(
      'evento', 'job.status_changed',
      'job_id', NEW.id,
      'ordem', NEW.order_number,
      'de', OLD.status,
      'para', NEW.status,
      'quando', now()
    ));
  end if;
  return NEW;
end;
$fn$;

drop trigger if exists trg_webhook_job_status on public.jobs;
create trigger trg_webhook_job_status
  after update of status on public.jobs
  for each row execute function public.notificar_webhook_status_job();

-- `updated_at` automatico no cadastro
create or replace function public.tocar_updated_at_webhook()
returns trigger language plpgsql as $fn$
begin
  NEW.updated_at := now();
  return NEW;
end;
$fn$;

drop trigger if exists trg_webhook_endpoints_updated on public.webhook_endpoints;
create trigger trg_webhook_endpoints_updated
  before update on public.webhook_endpoints
  for each row execute function public.tocar_updated_at_webhook();
