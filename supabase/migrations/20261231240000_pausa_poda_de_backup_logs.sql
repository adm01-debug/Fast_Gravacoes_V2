-- Pausa a poda semanal de backup_logs, que ficou fora da 20261231210000: a regra é guardar tudo.
-- Nada é apagado, o agendamento continua cadastrado e nenhuma tabela muda. Pode rodar mais de uma vez.
--
-- Para religar (só com ordem do dono):
--   SELECT cron.alter_job(jobid, active := true) FROM cron.job WHERE jobname = 'backup-log-retention-weekly';

DO $pausa$
DECLARE
  r record;
BEGIN
  -- Sem pg_cron (ensaio do zero no CI, banco local) não há o que pausar.
  IF to_regclass('cron.job') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'cron' AND p.proname = 'alter_job')
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('cron.job') AND attname = 'active') THEN
    RETURN;
  END IF;
  FOR r IN
    SELECT jobid FROM cron.job WHERE active AND jobname = 'backup-log-retention-weekly'
  LOOP
    PERFORM cron.alter_job(r.jobid, active := false);
  END LOOP;
END
$pausa$;
