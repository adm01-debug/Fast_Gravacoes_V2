-- ============================================================================
-- INT-02 ? agendamento de sincronizacao automatica (etapa "Sync agendado")
-- ============================================================================
-- A tela de Integracoes mostrava "Sincronizacao Automatica ? sync agendado
-- com sistemas externos" com o selo "Em breve". O que ja existia: as funcoes
-- de sync (bitrix24-sync action=pull, erp-api) funcionando quando alguem
-- apertava o botao, e o pg_cron configurado para alertas/metricas. Faltava
-- justamente o que a tela prometia: deixar o sync rodando sozinho.
--
-- Esta migration cria:
--   * `sync_agendamentos` ? a agenda vista pela tela (integracao, horario,
--     ligado/desligado, ultima execucao e resultado);
--   * `agendar_sync` / `remover_agendamento_sync` ? gravam na tabela E criam
--     ou apagam o job correspondente no pg_cron, usando o mesmo padrao dos
--     crons existentes (app_private.functions_base_url + x-cron-secret).
--     Gravar um e nao o outro era como o sistema ficava "agendado" na tela
--     e parado no servidor.
--   * `marcar_execucao_sync` ? a função de sync chama ao terminar para a tela
--     mostrar quando rodou e o que aconteceu.
--
-- Idempotente. Rollback:
--   drop function if exists public.marcar_execucao_sync(text, boolean, text);
--   drop function if exists public.remover_agendamento_sync(uuid);
--   drop function if exists public.agendar_sync(text, text);
--   drop table if exists public.sync_agendamentos;
-- ============================================================================

create table if not exists public.sync_agendamentos (
  id uuid primary key default gen_random_uuid(),
  integracao text not null check (integracao in ('bitrix24', 'erp')),
  cron_expressao text not null,
  descricao_horario text not null,
  ativo boolean not null default true,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  ultima_execucao timestamptz,
  ultimo_resultado text,
  unique (integracao)
);

comment on table public.sync_agendamentos is
  'Agenda de sincronizacao com sistemas externos; o job real vive no pg_cron.';

alter table public.sync_agendamentos enable row level security;

drop policy if exists "Perfis ativos leem agenda de sync" on public.sync_agendamentos;
create policy "Perfis ativos leem agenda de sync"
  on public.sync_agendamentos for select to authenticated
  using (public.has_any_active_role());

drop policy if exists "Gestao apaga agenda de sync" on public.sync_agendamentos;
create policy "Gestao apaga agenda de sync"
  on public.sync_agendamentos for delete to authenticated
  using (public.has_any_active_role());

grant select, delete on public.sync_agendamentos to authenticated;

-- ------------------------------------------------------------- agendar
create or replace function public.agendar_sync(p_integracao text, p_horario text)
returns public.sync_agendamentos
language plpgsql
security definer
set search_path = public, app_private, pg_temp
as $fn$
declare
  v_cron text;
  v_desc text;
  v_base text;
  v_path text;
  v_job text;
  v_row public.sync_agendamentos;
begin
  if not public.has_any_active_role() then
    raise exception 'Sem permissao para agendar sincronizacao.' using errcode = '42501';
  end if;

  -- Horarios oferecidos na tela (nao aceita expressao arbitraria vinda do
  -- navegador: cron malformado derruba o agendador inteiro).
  case p_horario
    when '15min' then v_cron := '*/15 * * * *'; v_desc := 'A cada 15 minutos';
    when '1hora' then v_cron := '0 * * * *';    v_desc := 'A cada hora';
    when '6horas' then v_cron := '0 */6 * * *'; v_desc := 'A cada 6 horas';
    when 'diario' then v_cron := '0 6 * * *';   v_desc := 'Todo dia as 6h';
    else
      raise exception 'Horario invalido: %', p_horario using errcode = '22023';
  end case;

  case p_integracao
    when 'bitrix24' then v_path := '/bitrix24-sync?action=pull';
    when 'erp' then v_path := '/erp-api?action=jobs';
    else
      raise exception 'Integracao invalida: %', p_integracao using errcode = '22023';
  end case;

  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise exception 'O agendador do banco (pg_cron) nao esta disponivel neste projeto.'
      using errcode = 'P0001';
  end if;

  v_base := app_private.functions_base_url();
  if v_base is null or btrim(v_base) = '' then
    raise exception 'Endereco das funcoes nao configurado; o sync nao conseguiria ser chamado.'
      using errcode = 'P0001';
  end if;

  v_job := 'sync-' || p_integracao;

  if exists (select 1 from cron.job where jobname = v_job) then
    perform cron.unschedule(v_job);
  end if;

  perform cron.schedule(
    v_job,
    v_cron,
    format(
      'SELECT net.http_post(url := app_private.functions_base_url() || %L, headers := jsonb_build_object('
      '''Content-Type'', ''application/json'', '
      '''x-cron-secret'', coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''cron_secret''), ''''), '
      '''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), '''')'
      '), body := ''{}''::jsonb)',
      v_path
    )
  );

  insert into public.sync_agendamentos (integracao, cron_expressao, descricao_horario, ativo)
  values (p_integracao, v_cron, v_desc, true)
  on conflict (integracao) do update
    set cron_expressao = excluded.cron_expressao,
        descricao_horario = excluded.descricao_horario,
        ativo = true
  returning * into v_row;

  return v_row;
end;
$fn$;

-- ------------------------------------------------------------- remover
create or replace function public.remover_agendamento_sync(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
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
$fn$;

-- ------------------------------------------------- registrar execucao
create or replace function public.marcar_execucao_sync(
  p_integracao text,
  p_ok boolean,
  p_resultado text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
begin
  update public.sync_agendamentos
     set ultima_execucao = now(),
         ultimo_resultado = left(coalesce(p_resultado, case when p_ok then 'Concluido' else 'Falhou' end), 300)
   where integracao = p_integracao;
end;
$fn$;

grant execute on function public.agendar_sync(text, text) to authenticated;
grant execute on function public.remover_agendamento_sync(uuid) to authenticated;
revoke all on function public.marcar_execucao_sync(text, boolean, text) from public, anon, authenticated;
grant execute on function public.marcar_execucao_sync(text, boolean, text) to service_role;
