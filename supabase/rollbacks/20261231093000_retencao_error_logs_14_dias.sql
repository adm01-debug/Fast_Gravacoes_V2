-- Desfaz 20261231093000_retencao_error_logs_14_dias: purga de error_logs volta a 30 dias.
-- Corpo = definicao real de producao (medida em 31/12/2026 na copia da estrutura).
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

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

  delete from public.error_logs where created_at < now() - interval '30 days';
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


COMMIT;
