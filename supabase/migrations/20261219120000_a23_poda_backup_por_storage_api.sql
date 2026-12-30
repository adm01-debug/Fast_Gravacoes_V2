-- NAO RENOMEAR NEM APAGAR: esta versao esta no registro do banco de producao. Sem o arquivo, a
-- integracao do Supabase para em "Remote migration versions not found in local" e nenhuma outra
-- migration e aplicada (aconteceu em 27/12/2026, quando ele virou 20261219110000).
-- Conteudo identico ao da 20261219110000: rodar os dois da o mesmo resultado.
-- A.4.15 / A.4.16 / A.23.7 / A.23.30 / A.23.37 / A.23.38 / A.23.39 —
-- o cron `backup-retention-weekly` (migration G17) nunca conseguiu podar o
-- balde `backups`: o comando fazia
--   DELETE FROM storage.objects WHERE bucket_id = 'backups' AND created_at < ...
-- e desde a lockdown do schema de storage o Postgres recusa DELETE direto
-- ("Direct deletion from storage tables is not allowed. Use the Storage API
-- instead"). Resultado em producao: o job falhava em toda execucao desde a
-- criacao (unica linha em cron.job_run_details = failed, 2026-12-20), o
-- `backup_logs` chegava a 15 linhas mas o balde crescia sem limite.
--
-- Correcao: a poda do balde passa para `cron-cleanup` (edge function, ja
-- diaria as 06:50), que usa `storage.remove()` — o unico caminho permitido.
-- Esta migration remove o job quebrado e mantem a poda do historico de
-- execucao (`backup_logs`), que e SQL puro e funciona.
--
-- Nada de dado e apagado aqui: so se remove um agendamento que nunca
-- funcionou. A retencao de 30 dias ja vale para `backup_logs` desde a G17.

DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente - nada a reagendar';
    RETURN;
  END IF;

  BEGIN
    PERFORM cron.unschedule('backup-retention-weekly');
  EXCEPTION WHEN OTHERS THEN
    NULL; -- job ja nao existia
  END;

  -- Retencao do historico de execucao continua em SQL (sem storage).
  PERFORM cron.schedule(
    'backup-log-retention-weekly',
    '45 6 * * 0',
    $cmd$DELETE FROM public.backup_logs WHERE created_at < now() - interval '30 days'$cmd$
  );

  RAISE NOTICE 'backup-retention-weekly removido; backup-log-retention-weekly agendado (poda do balde ficou no cron-cleanup).';
END $$;

COMMENT ON TABLE public.backup_logs IS
  'A.4.15: uma linha por execucao de backup-scheduler. Retencao 30 dias (job backup-log-retention-weekly). A poda dos arquivos no balde backups e feita por cron-cleanup via Storage API (DELETE direto em storage.objects e proibido desde a lockdown do schema).';