-- ============================================================================
-- Desfazer de 20261231237000_cron_16_jobs_sem_bearer_vencido.sql
--
-- Recoloca o par 'Authorization', 'Bearer ' || <chave de runtime_config> nos
-- 16 jobs que a migration editou, SEM substituir o comando inteiro: insere o
-- par dentro de jsonb_build_object, sem tocar em URL, corpo, timeout nem
-- x-cron-secret.
--
-- So para reverter a migration; nao e caminho de operacao normal: a chave
-- que este desfazer volta a ler esta vencida.
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $cron16r$
DECLARE
  v_volta int := 0;
BEGIN
  UPDATE cron.job j
     SET command = regexp_replace(
           j.command,
           'jsonb_build_object\(\s*''Content-Type''\s*,\s*''application/json''\s*,',
           'jsonb_build_object(''Content-Type'', ''application/json'', ''Authorization'', ''Bearer '' || coalesce((SELECT value FROM app_private.runtime_config WHERE key = ''service_role_key''), ''''),',
           'i')
   WHERE j.command LIKE '%jsonb_build_object%'
     AND j.command LIKE '%Content-Type%'
     AND j.command NOT LIKE '%''Authorization''%';

  GET DIAGNOSTICS v_volta = ROW_COUNT;
  RAISE NOTICE 'CRON-16 desfazer: % job(s) com o par Bearer recolocado', v_volta;
END
$cron16r$;

COMMIT;