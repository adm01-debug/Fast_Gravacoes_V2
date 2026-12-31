-- ============================================================================
-- Desfazer de 20261231237000_cron_16_jobs_sem_bearer_vencido.sql
--
-- Recoloca o par 'Authorization', 'Bearer ' || <chave de runtime_config> nos
-- jobs que a migration editou, SEM substituir o comando inteiro: insere o par
-- em jsonb_build_object, sem tocar em URL, corpo, timeout nem x-cron-secret.
--
-- Usa cron.alter_job, nao UPDATE cron.job: no Supabase o usuario postgres nao
-- tem UPDATE na tabela cron.job (permission denied for table job).
--
-- So para reverter a migration; nao e caminho de operacao normal: a chave
-- que este desfazer volta a ler esta vencida.
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $cron16r$
DECLARE
  v_job   record;
  v_novo  text;
  v_volta integer := 0;
BEGIN
  IF to_regclass('cron.job') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'cron' AND p.proname = 'alter_job') THEN
    RAISE NOTICE 'CRON-16 desfazer: sem pg_cron neste banco, nada a alterar';
    RETURN;
  END IF;

  FOR v_job IN
    SELECT jobid, jobname, command FROM cron.job
     WHERE command LIKE '%jsonb_build_object%'
       AND command LIKE '%Content-Type%'
       AND command NOT LIKE '%''Authorization''%'
     ORDER BY jobid
  LOOP
    v_novo := regexp_replace(
      v_job.command,
      'jsonb_build_object\(\s*''Content-Type''\s*,\s*''application/json''\s*,',
      'jsonb_build_object(''Content-Type'', ''application/json'', ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), ''''),',
      'i');

    CONTINUE WHEN v_novo IS NOT DISTINCT FROM v_job.command;

    BEGIN
      EXECUTE 'EXPLAIN ' || v_novo;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION
        'CRON-16 desfazer: a rotina % (%) ficaria invalida, nada foi alterado: %',
        v_job.jobid, v_job.jobname, SQLERRM;
    END;

    PERFORM cron.alter_job(job_id := v_job.jobid, command := v_novo);
    v_volta := v_volta + 1;
  END LOOP;

  RAISE NOTICE 'CRON-16 desfazer: % job(s) com o par Bearer recolocado', v_volta;
END
$cron16r$;

COMMIT;