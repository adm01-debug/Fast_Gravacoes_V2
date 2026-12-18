-- =============================================================================
-- A.4.77 — retenção das tabelas que cresciam para sempre
--
-- O dono já tinha decidido os prazos em docs/operacoes/RETENCAO-DE-LOGS.md
-- (seção "Sem retenção hoje"):
--   audit_log              -> 12 meses (LGPD/forense)
--   job_status_audit       -> FORA da purga (ver nota abaixo)
--   machine_health_metrics -> 12 meses (rollup mensal é passo separado)
--   webhook_deliveries     -> 90 dias
--
-- Até aqui `purge_old_logs()` limpava 11 tabelas e deixava essas 4 sem
-- roteiro, e `docs/operacoes/RETENCAO-DE-LOGS.md` pedia "estender
-- purge_old_logs()" — é o que esta migration faz. Sem cron novo: a função já
-- é chamada em SQL puro pelo job `purge-old-logs-daily` (03:15 UTC),
-- versionado em 20261002130000_csp_reports_retention.sql.
--
-- Guardas:
--   * `to_regclass` — a tabela pode não existir em ambiente de teste; cada
--     bloco das quatro novas só roda quando ela existe.
--   * `webhook_deliveries` só apaga entrega JÁ resolvida ('entregue' ou
--     'falhou'). 'pendente' e 'tentando' ficam, senão a fila perderia
--     trabalho vivo.
--   * `machine_health_metrics` usa `calculated_at` como referência (é quando
--     o período foi consolidado; `period_start` seria mais velho e apagaria
--     o mês corrente cedo demais).
--   * `job_status_audit` NAO entra na purga. Desde a etapa 108
--     (20261204091000_f108_f205_f207_uma_trilha_de_os.sql:46-50) a tabela e
--     DESCONTINUADA: o trigger tr_audit_job_changes saiu, ninguem mais
--     escreve, e as linhas antigas foram preservadas de proposito como
--     historico congelado. Apagar por idade destruiria justamente o que a
--     etapa 108 quis guardar. O historico vivo e `job_status_history`, e esse
--     nao tem data de corte definida pelo dono.
--   * `audit_log` tem o trigger `audit_log_no_delete`
--     (20260421004919:64-66) que levanta 42501 em QUALQUER delete. A retenção
--     desliga só esse trigger dentro da transação da função e religa antes de
--     sair — por isso o DELETE fica num bloco BEGIN/EXCEPTION próprio: se algo
--     falhar, o trigger volta de qualquer forma e a função não aborta a purga
--     das outras tabelas.
-- =============================================================================

create or replace function public.purge_old_logs()
returns table(table_name text, deleted_count bigint)
language plpgsql
security definer
set search_path to 'public'
as $function$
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

comment on function public.purge_old_logs() is
  'Retenção de logs (docs/operacoes/RETENCAO-DE-LOGS.md). A.4.77: inclui audit_log e machine_health_metrics (12 meses) e webhook_deliveries (90 dias, só entregas resolvidas). job_status_audit fica fora: descontinuada e congelada pela etapa 108.';

revoke all on function public.purge_old_logs() from public;
grant execute on function public.purge_old_logs() to service_role;