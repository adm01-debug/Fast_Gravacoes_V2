-- =============================================================================
-- Retenção de `error_logs`: 30 dias -> 14 dias
--
-- Estado real (docs/contexto/supabase/stats.md, 24/12): `public.error_logs` tem
-- ~594,7 mil linhas e 1,3 GB num banco de 1,4 GB — 93% do banco é log.
--
-- O cron JÁ poda: `purge-old-logs-daily` (`15 3 * * *`, ativo) chama
-- `public.purge_old_logs()` (docs/contexto/supabase/cron.md, job id 7), que já
-- tem a linha `delete from public.error_logs where created_at < now() -
-- interval '30 days'`. Não falta cron — a janela é que é larga demais para o
-- volume. Por isso esta migration ajusta a janela em vez de agendar outro job.
--
-- Por que 14 dias: o painel de monitoramento lê no máximo 7 dias
-- (`src/features/admin/hooks/useMonitoringData.ts:8-12`) e o de telemetria tem
-- `7d` como maior preset (`src/pages/AdminTelemetriaPage.tsx:135-137`). 14 dias
-- mantém toda a janela de diagnóstico com folga e alinha `error_logs` com
-- `query_telemetry` e `telemetry_traces`, que já são 14 dias.
--
-- A poda da sobra (linhas entre 14 e 30 dias) fica para a própria execução das
-- 03:15 UTC — esta migration não apaga dado em massa.
--
-- Único trecho alterado do corpo da função: o interval de `error_logs`. O resto
-- é a definição em produção (docs/contexto/supabase/functions/public/
-- purge_old_logs__12ae32cb1ec02d01.sql), copiada sem mudança. CREATE OR REPLACE
-- preserva os GRANTs existentes e é idempotente.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.purge_old_logs()
 RETURNS TABLE(table_name text, deleted_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_deleted bigint;
begin
  delete from public.rate_limit_logs where created_at < now() - interval '7 days';
  get diagnostics v_deleted = row_count;
  table_name := 'rate_limit_logs'; deleted_count := v_deleted; return next;

  delete from public.login_audit where created_at < now() - interval '90 days';
  get diagnostics v_deleted = row_count;
  table_name := 'login_audit'; deleted_count := v_deleted; return next;

  delete from public.security_events where created_at < now() - interval '180 days';
  get diagnostics v_deleted = row_count;
  table_name := 'security_events'; deleted_count := v_deleted; return next;

  delete from public.webhook_logs where created_at < now() - interval '30 days';
  get diagnostics v_deleted = row_count;
  table_name := 'webhook_logs'; deleted_count := v_deleted; return next;

  -- Janela encurtada de 30 para 14 dias (ver cabeçalho).
  delete from public.error_logs where created_at < now() - interval '14 days';
  get diagnostics v_deleted = row_count;
  table_name := 'error_logs'; deleted_count := v_deleted; return next;

  delete from public.geo_blocking_logs where created_at < now() - interval '60 days';
  get diagnostics v_deleted = row_count;
  table_name := 'geo_blocking_logs'; deleted_count := v_deleted; return next;

  delete from public.push_notifications
    where created_at < now() - interval '60 days'
      and status in ('sent', 'delivered', 'failed');
  get diagnostics v_deleted = row_count;
  table_name := 'push_notifications'; deleted_count := v_deleted; return next;

  delete from public.query_telemetry where created_at < now() - interval '14 days';
  get diagnostics v_deleted = row_count;
  table_name := 'query_telemetry'; deleted_count := v_deleted; return next;

  delete from public.telemetry_traces where created_at < now() - interval '14 days';
  get diagnostics v_deleted = row_count;
  table_name := 'telemetry_traces'; deleted_count := v_deleted; return next;

  delete from public.edge_health_history where captured_at < now() - interval '30 days';
  get diagnostics v_deleted = row_count;
  table_name := 'edge_health_history'; deleted_count := v_deleted; return next;

  -- --------------------------------------------------------- A.4.77 (novas)
  -- audit_log e append-only (trigger audit_log_no_delete). A retenção é a
  -- única exceção prevista: o trigger sai só dentro desta transação e volta
  -- no bloco EXCEPTION se qualquer coisa falhar.
  if to_regclass('public.audit_log') is not null then
    v_deleted := 0;
    begin
      alter table public.audit_log disable trigger audit_log_no_delete;
      delete from public.audit_log where created_at < now() - interval '12 months';
      get diagnostics v_deleted = row_count;
      alter table public.audit_log enable trigger audit_log_no_delete;
    exception when others then
      alter table public.audit_log enable trigger audit_log_no_delete;
      raise warning 'purge_old_logs: audit_log nao purgado (%), %', sqlstate, sqlerrm;
      v_deleted := 0;
    end;
    table_name := 'audit_log'; deleted_count := v_deleted; return next;
  end if;

  if to_regclass('public.machine_health_metrics') is not null then
    delete from public.machine_health_metrics where calculated_at < now() - interval '12 months';
    get diagnostics v_deleted = row_count;
    table_name := 'machine_health_metrics'; deleted_count := v_deleted; return next;
  end if;

  if to_regclass('public.webhook_deliveries') is not null then
    delete from public.webhook_deliveries
      where created_at < now() - interval '90 days'
        and status in ('entregue', 'falhou');
    get diagnostics v_deleted = row_count;
    table_name := 'webhook_deliveries'; deleted_count := v_deleted; return next;
  end if;

  return;
end;
$function$;
