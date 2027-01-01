-- Volta da 20261231240000: religa a poda semanal de backup_logs que a migration pausou.
\set ON_ERROR_STOP on
BEGIN;
DO $volta$
DECLARE
  r record;
BEGIN
  IF to_regclass('cron.job') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'cron' AND p.proname = 'alter_job')
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('cron.job') AND attname = 'active') THEN
    RETURN;
  END IF;
  FOR r IN
    SELECT jobid FROM cron.job WHERE NOT active AND jobname = 'backup-log-retention-weekly'
  LOOP
    PERFORM cron.alter_job(r.jobid, active := true);
  END LOOP;
END
$volta$;
COMMIT;
