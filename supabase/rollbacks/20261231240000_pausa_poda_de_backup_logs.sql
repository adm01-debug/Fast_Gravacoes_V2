-- DESFAZER de 20261231240000_pausa_poda_de_backup_logs.sql
--
-- Religa o agendamento da poda semanal de backup_logs que a correcao pausou.
-- So mexe no agendamento: nenhuma tabela e nenhuma linha sao tocadas aqui.
--
-- ATENCAO: a poda apaga linhas de backup_logs mais antigas que a retencao. Ele
-- ficou pausado por ordem do dono ("a regra e guardar tudo"). Rodar este arquivo
-- religa o apagamento na proxima execucao do cron.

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
  FOR r IN SELECT jobid FROM cron.job WHERE jobname = 'backup-log-retention-weekly'
  LOOP
    PERFORM cron.alter_job(r.jobid, active := true);
  END LOOP;
END
$religa$;
