-- Fecha o acesso de visitante (anon/PUBLIC) a quatro funcoes de public que
-- nasceram antes de 20260905120000_revoke_exec_sql_public_access.sql e ficaram
-- chamaveis por /rest/v1/rpc/<nome> com a anon key:
--   check_tpm_schedules_notifications(), process_tpm_notifications_cron(),
--   refresh_operator_rankings(text) e packaging_task_sla_status(...).
--
-- Regra do dono: funcao orfa recebe uso, nao e apagada. As tres primeiras agora
-- tem uso (notificacao TPM, ranking do operador N36) e a quarta e chamada pelo
-- alerta de SLA da embalagem; por isso esta migration so REVOGA o EXECUTE de
-- PUBLIC e anon e nao apaga nada. `authenticated` fica como cada funcao define.
-- Assinatura achada no catalogo: sobrevive a mudanca de argumentos.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS assinatura
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        'check_tpm_schedules_notifications',
        'process_tpm_notifications_cron',
        'refresh_operator_rankings',
        'packaging_task_sla_status'
      )
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon', r.assinatura);
  END LOOP;
END
$$;
