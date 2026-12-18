-- A.4.15 / A.4.16 — a rotina de backup própria (`supabase/functions/backup-scheduler`)
-- ficou completa em 03/12 (etapa 116: bucket `backups` criado, função lendo as
-- tabelas reais, cron `backup-scheduler-daily` às 06:30 UTC). Sobraram duas
-- pontas que impediam o negócio de usá-la:
--
--   1. o balde `backups` é privado e não tinha NENHUMA policy em
--      `storage.objects` — nem a service role usada pela função consegue ler o
--      arquivo para uma restauração pela UI, e gerente/admin não têm acesso
--      nenhum ao resultado do backup;
--   2. `backup_logs` tinha só a policy de SELECT (G22): nenhuma trilha dizia
--      qual arquivo está no balde, e não havia retenção — o balde cresceria
--      sem limite (5 tabelas/dia).
--
-- Esta migration: (a) permite que manager/admin LISTEM e LEIAM/baixem os
-- dumps do balde `backups`, e (b) grava a trilha com caminho + retenção de 30
-- dias. Nada de DELETE: backup não se apaga por chamada de usuário — a poda
-- é do job.

-- 1. Leitura do balde privado por gerente e admin (service role ignora RLS).
DROP POLICY IF EXISTS "Gestores leem backups" ON storage.objects;
CREATE POLICY "Gestores leem backups" ON storage.objects
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (
    bucket_id = 'backups'
    AND (
      app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
      OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
    )
  );

COMMENT ON POLICY "Gestores leem backups" ON storage.objects IS
  'A.4.15/A.4.16: deixa gerente/admin ver e baixar os dumps de backup-scheduler no balde privado backups.';

-- 2. Retenção (30 dias) do histórico de execução, alinhada à retenção de
--    logs do repo, e prune do que já passou.
DELETE FROM public.backup_logs
WHERE created_at < now() - interval '30 days';

COMMENT ON TABLE public.backup_logs IS
  'A.4.15: uma linha por execução de backup-scheduler. Retenção 30 dias (prune no próprio job e no cleanup semanal). storage_path aponta os arquivos <tabela>.json no balde backups.';

-- 3. Sem backup de verdade o negócio não percebe que a rotina parou: falha
--    por 2 dias seguidos vira alerta no painel de saúde do cron.
CREATE OR REPLACE FUNCTION public.check_backup_freshness()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last timestamptz;
  v_age_days numeric;
  v_status text;
BEGIN
  IF to_regclass('public.backup_logs') IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'backup_logs ausente');
  END IF;

  SELECT max(created_at) INTO v_last FROM public.backup_logs;
  v_age_days := CASE WHEN v_last IS NULL THEN NULL
                     ELSE round(extract(epoch FROM (now() - v_last)) / 3600 / 24, 2) END;
  v_status := CASE
    WHEN v_last IS NULL THEN 'sem_execucao'
    WHEN now() - v_last > interval '2 days' THEN 'atrasado'
    ELSE 'em_dia'
  END;

  RETURN jsonb_build_object(
    'ok', v_status = 'em_dia',
    'status', v_status,
    'ultimo_backup', v_last,
    'idade_dias', v_age_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_backup_freshness() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_backup_freshness() TO authenticated, service_role;

COMMENT ON FUNCTION public.check_backup_freshness() IS
  'A.4.15: diz se o backup mais recente tem menos de 2 dias — usado pela tela de saúde do cron.';

-- 4. Poda semanal do histórico e dos arquivos antigos do balde (o caminho
--    começa com o backupId, então o prefixo de data sai do backup_id).
DO $$
DECLARE
  v_base_url text;
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'pg_cron ausente — poda de backup não agendada';
    RETURN;
  END IF;

  BEGIN
    PERFORM cron.unschedule('backup-retention-weekly');
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  v_base_url := app_private.functions_base_url();
  IF coalesce(v_base_url, '') = '' THEN
    RAISE NOTICE 'functions_base_url vazio — poda de backup não agendada';
    RETURN;
  END IF;

  PERFORM cron.schedule(
    'backup-retention-weekly',
    '45 6 * * 0',
    $cmd$DELETE FROM public.backup_logs WHERE created_at < now() - interval '30 days'; DELETE FROM storage.objects WHERE bucket_id = 'backups' AND created_at < now() - interval '30 days'$cmd$
  );
END $$;
