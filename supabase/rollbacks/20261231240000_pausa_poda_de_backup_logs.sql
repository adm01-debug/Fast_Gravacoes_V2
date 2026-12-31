-- Desfaz 20261231240000_pausa_poda_de_backup_logs: a poda semanal de backup_logs
-- (backup-log-retention-weekly) volta a rodar.
--
-- ATENCAO: com o job ativo, backup_logs com mais de 30 dias passa a ser apagado.
-- A regra atual do dono e guardar tudo; religar so com ordem dele.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

DO $religa$
DECLARE
  r record;
BEGIN
  IF to_regclass('cron.job') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'cron' AND p.proname = 'alter_job')
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('cron.job') AND attname = 'active') THEN
    RETURN;
  END IF;
  FOR r IN SELECT jobid FROM cron.job WHERE NOT active AND jobname = 'backup-log-retention-weekly'
  LOOP
    PERFORM cron.alter_job(r.jobid, active := true);
  END LOOP;
END
$religa$;

COMMIT;
