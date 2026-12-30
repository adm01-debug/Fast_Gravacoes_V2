CREATE OR REPLACE FUNCTION public.agendar_sync(p_integracao text, p_horario text)
 RETURNS sync_agendamentos
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'app_private', 'pg_temp'
AS $function$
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
    -- Espelho de cadastros (G20): o unico sync de entrada do lado do ERP.
    -- 'erp' e o nome legado do mesmo agendamento.
    when 'cadastros' then v_path := '/erp-api/cadastros/snapshot';
    when 'erp' then v_path := '/erp-api/cadastros/snapshot';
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
$function$
