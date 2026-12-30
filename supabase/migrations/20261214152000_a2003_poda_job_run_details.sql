-- A.20.3 / A.20.62: purge_old_logs poda as tabelas de log, mas não a própria tabela de
-- histórico do pg_cron (job_run_details), que cresce sem limite (2 linhas por execução,
-- 30 jobs, várias execuções por dia). Aqui só a poda de 30 dias; VACUUM FULL continua
-- sendo janela operacional do dono (não cabe em migration).
CREATE OR REPLACE FUNCTION public.purge_cron_run_details()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, cron
AS $$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM cron.job_run_details
   WHERE end_time < now() - interval '30 days'
     AND status IN ('succeeded', 'failed');
  GET DIAGNOSTICS v_deleted = row_count;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_cron_run_details() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_cron_run_details() TO service_role;

SELECT cron.schedule(
  'purge-cron-run-details-daily',
  '15 7 * * *',
  $$SELECT public.purge_cron_run_details();$$
);