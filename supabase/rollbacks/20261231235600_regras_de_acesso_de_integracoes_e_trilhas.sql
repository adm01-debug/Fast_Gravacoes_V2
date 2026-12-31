-- Volta da 20261231235600: repoe regras, permissoes e as duas funcoes como estavam em 27/12/2026.
BEGIN;
SET LOCAL lock_timeout = '5s';
GRANT ALL ON public.webhook_endpoints, public.webhook_deliveries, public.sync_agendamentos TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.audit_log, public.backup_logs TO authenticated;
DROP POLICY IF EXISTS "Staff grava audit_log" ON public.audit_log;
CREATE POLICY "Staff grava audit_log" ON public.audit_log FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
-- Sem esta restritiva a permissiva acima fica sozinha e a trilha passa a aceitar
-- linha escrita pelo app. Producao tem as duas lado a lado (medido 31/12/2026).
DROP POLICY IF EXISTS "Deny all changes to audit logs" ON public.audit_log;
CREATE POLICY "Deny all changes to audit logs" ON public.audit_log AS RESTRICTIVE FOR ALL TO public USING (false);
DROP POLICY IF EXISTS "Staff grava backup_logs" ON public.backup_logs;
CREATE POLICY "Staff grava backup_logs" ON public.backup_logs FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
DROP POLICY IF EXISTS "Staff grava webhook_endpoints" ON public.webhook_endpoints;
CREATE POLICY "Staff grava webhook_endpoints" ON public.webhook_endpoints FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
DROP POLICY IF EXISTS "Staff grava webhook_deliveries" ON public.webhook_deliveries;
CREATE POLICY "Staff grava webhook_deliveries" ON public.webhook_deliveries FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
DROP POLICY IF EXISTS "Staff grava sync_agendamentos" ON public.sync_agendamentos;
CREATE POLICY "Staff grava sync_agendamentos" ON public.sync_agendamentos FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
DROP POLICY IF EXISTS "Gestao cadastra webhooks" ON public.webhook_endpoints;
CREATE POLICY "Gestao cadastra webhooks" ON public.webhook_endpoints FOR INSERT TO authenticated WITH CHECK (public.has_any_active_role() AND criado_por = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Gestao atualiza webhooks" ON public.webhook_endpoints;
CREATE POLICY "Gestao atualiza webhooks" ON public.webhook_endpoints FOR UPDATE TO authenticated USING (public.has_any_active_role()) WITH CHECK (public.has_any_active_role());
DROP POLICY IF EXISTS "Gestao remove webhooks" ON public.webhook_endpoints;
CREATE POLICY "Gestao remove webhooks" ON public.webhook_endpoints FOR DELETE TO authenticated USING (public.has_any_active_role());
DROP POLICY IF EXISTS "Perfis ativos leem webhooks" ON public.webhook_endpoints;
CREATE POLICY "Perfis ativos leem webhooks" ON public.webhook_endpoints FOR SELECT TO authenticated USING (public.has_any_active_role());
DROP POLICY IF EXISTS "Perfis ativos leem entregas" ON public.webhook_deliveries;
CREATE POLICY "Perfis ativos leem entregas" ON public.webhook_deliveries FOR SELECT TO authenticated USING (public.has_any_active_role());
DROP POLICY IF EXISTS "Gestao apaga agenda de sync" ON public.sync_agendamentos;
CREATE POLICY "Gestao apaga agenda de sync" ON public.sync_agendamentos FOR DELETE TO authenticated USING (public.has_any_active_role());

CREATE OR REPLACE FUNCTION public.agendar_sync(p_integracao text, p_horario text)
 RETURNS sync_agendamentos
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'app_private', 'pg_temp'
AS $function$
DECLARE
  v_cron text;
  v_desc text;
  v_base text;
  v_path text;
  v_job text;
  v_row public.sync_agendamentos;
BEGIN
  IF NOT public.has_any_active_role() THEN
    RAISE EXCEPTION 'Sem permissao para agendar sincronizacao.' USING ERRCODE = '42501';
  END IF;

  CASE p_horario
    WHEN '15min' THEN v_cron := '*/15 * * * *'; v_desc := 'A cada 15 minutos';
    WHEN '1hora' THEN v_cron := '0 * * * *';    v_desc := 'A cada hora';
    WHEN '6horas' THEN v_cron := '0 */6 * * *'; v_desc := 'A cada 6 horas';
    WHEN 'diario' THEN v_cron := '0 6 * * *';   v_desc := 'Todo dia as 6h';
    ELSE
      RAISE EXCEPTION 'Horario invalido: %', p_horario USING ERRCODE = '22023';
  END CASE;

  CASE p_integracao
    -- Espelho de cadastros (G20): unico sync de entrada do lado do ERP.
    -- 'erp' e o nome legado do mesmo agendamento.
    WHEN 'cadastros' THEN v_path := '/erp-api/cadastros/snapshot';
    WHEN 'erp' THEN v_path := '/erp-api/cadastros/snapshot';
    ELSE
      RAISE EXCEPTION 'Integracao invalida: %', p_integracao USING ERRCODE = '22023';
  END CASE;

  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE EXCEPTION 'O agendador do banco (pg_cron) nao esta disponivel neste projeto.'
      USING ERRCODE = 'P0001';
  END IF;

  v_base := app_private.functions_base_url();
  IF v_base IS NULL OR btrim(v_base) = '' THEN
    RAISE EXCEPTION 'Endereco das funcoes nao configurado; o sync nao conseguiria ser chamado.'
      USING ERRCODE = 'P0001';
  END IF;

  v_job := 'sync-' || p_integracao;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = v_job) THEN
    PERFORM cron.unschedule(v_job);
  END IF;

  PERFORM cron.schedule(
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

  INSERT INTO public.sync_agendamentos (integracao, cron_expressao, descricao_horario, ativo)
  VALUES (p_integracao, v_cron, v_desc, true)
  ON CONFLICT (integracao) DO UPDATE
    SET cron_expressao = excluded.cron_expressao,
        descricao_horario = excluded.descricao_horario,
        ativo = true
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$function$;

CREATE OR REPLACE FUNCTION public.remover_agendamento_sync(p_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
$function$;
COMMIT;
