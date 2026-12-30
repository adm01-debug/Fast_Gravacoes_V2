-- G.17b — o cron 101 (backup-retention-weekly, 45 6 * * 0) falha em 100% das
-- execuções:
--   ERROR: Direct deletion from storage tables is not allowed. Use the Storage
--   API instead. CONTEXT: PL/pgSQL function storage.protect_delete()
--
-- Causa: a G.17 (20261207160000) agendou duas instruções no mesmo comando —
--   DELETE FROM public.backup_logs ...;
--   DELETE FROM storage.objects WHERE bucket_id = 'backups' ...
-- A segunda é barrada pelo gatilho `storage.protect_delete()` do Supabase, que
-- proíbe DELETE direto em tabelas do schema storage. Como pg_cron roda o
-- comando inteiro numa transação só, o erro derruba também a primeira: desde
-- 07/12 nem o histórico de `backup_logs` é podado (nenhuma outra rotina cobre
-- essa tabela — `purge_old_logs`, do cron 7, não a inclui) e o balde `backups`
-- cresce sem limite.
--
-- Correção: o job passa a fazer só o que SQL pode fazer — a poda de
-- `backup_logs` (30 dias, mesma retenção da G.17). Apagar objeto do balde exige
-- a Storage API (chamada HTTP autenticada), que é trabalho da edge function
-- `supabase/functions/backup-scheduler` — hoje sem retenção nenhuma. Enquanto
-- isso não existir, a poda dos arquivos do balde continua pendente.
--
-- Atenção: `backup_logs` está com 0 linhas em produção
-- (docs/contexto/supabase/stats.md), mesmo com o cron 42
-- (backup-scheduler-daily) concluindo com sucesso em 21, 22 e 23/12
-- (docs/contexto/supabase/cron-runs.md). Ou seja: a poda SQL deste job hoje não
-- apaga nada, e não existe trilha de quais arquivos estão no balde. Quem for
-- implementar a remoção dos arquivos não pode depender de
-- `backup_logs.storage_path`: terá que enumerar o balde pela Storage API
-- (`supabase.storage.from('backups').list()`).
--
-- Idempotente: desagenda antes de agendar. Rollback:
--   SELECT cron.unschedule('backup-retention-weekly');

DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente — poda de backup não reagendada';
    RETURN;
  END IF;

  BEGIN
    PERFORM cron.unschedule('backup-retention-weekly');
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  PERFORM cron.schedule(
    'backup-retention-weekly',
    '45 6 * * 0',
    $cmd$DELETE FROM public.backup_logs WHERE created_at < now() - interval '30 days'$cmd$
  );
END $$;

COMMENT ON TABLE public.backup_logs IS
  'A.4.15: uma linha por execução de backup-scheduler. Retenção 30 dias (cron backup-retention-weekly). G.17b: a poda dos arquivos no balde backups saiu do cron (storage.protect_delete bloqueia DELETE direto) e ainda precisa ser feita pela Storage API na edge function backup-scheduler. Em produção a tabela está com 0 linhas, então storage_path não serve de trilha dos arquivos no balde: a remoção terá que enumerar o balde pela Storage API.';

-- Verificação (depois do deploy):
--   SELECT jobid, command FROM cron.job WHERE jobname = 'backup-retention-weekly';
--   SELECT d.jobid, d.status, d.return_message
--     FROM cron.job_run_details d
--     JOIN cron.job j USING (jobid)
--    WHERE j.jobname = 'backup-retention-weekly'
--    ORDER BY d.start_time DESC
--    LIMIT 1;
