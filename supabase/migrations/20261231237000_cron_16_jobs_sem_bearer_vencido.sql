-- ============================================================================
-- CRON-16: os jobs do pg_cron param de carregar a chave vencida.
--
-- Medido em producao (31/12/2026): jobs de cron.job montavam
--   'Authorization', 'Bearer ' || <chave de app_private.runtime_config>
-- no cabecalho de app_private.enfileirar_cron. Todos ja mandam
-- 'x-cron-secret', e os destinos aceitam esse segredo (requireCronSecret ou
-- requireUserOrCronSecret). O Bearer da chave antiga era lixo no cabecalho e
-- ainda lia a chave vencida a cada execucao.
--
-- Usa cron.alter_job(job_id, command := ...), e nao UPDATE cron.job: no
-- Supabase o usuario postgres nao tem UPDATE na tabela cron.job (o ensaio com
-- a conta da producao devolveu 'permission denied for table job'; o ensaio
-- anterior passou so porque rodava como superusuario).
--
-- EDITA o comando que esta la: tira somente o par Authorization/Bearer e
-- mantem URL, corpo, timeout e x-cron-secret. Nao chuta comando novo. Antes de
-- gravar, confere com EXPLAIN que o comando resultante compila; se nao
-- compilar, aborta sem alterar nada.
--
-- Idempotente: job ja sem a chave nao e tocado.
-- Rollback: 20261231237000_cron_16_jobs_volta_ao_bearer.sql
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $cron16$
DECLARE
  v_job   record;
  v_novo  text;
  v_total integer := 0;
  v_sobra integer;
BEGIN
  -- Banco sem pg_cron (ensaio do zero na CI, banco local): nada a fazer.
  IF to_regclass('cron.job') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'cron' AND p.proname = 'alter_job') THEN
    RAISE NOTICE 'CRON-16: sem pg_cron neste banco, nada a alterar';
    RETURN;
  END IF;

  FOR v_job IN
    SELECT jobid, jobname, command FROM cron.job
     WHERE command LIKE '%service_role_key%' ORDER BY jobid
  LOOP
    -- forma com coalesce(...) e SELECT de runtime_config
    v_novo := regexp_replace(
      v_job.command,
      ',\s*''Authorization''\s*,\s*''Bearer\s''\s*\|\|\s*coalesce\(\s*\(\s*SELECT\s+value\s+FROM\s+app_private\.runtime_config\s+WHERE\s+key\s*=\s*''service_role_key''\s*\)\s*,\s*''''\s*\)',
      '', 'gi');
    -- forma com runtime_config_get(...) e/ou sem coalesce
    v_novo := regexp_replace(
      v_novo,
      ',\s*''Authorization''\s*,\s*''Bearer\s''\s*\|\|\s*(coalesce\(\s*)?(\(\s*SELECT\s+value\s+FROM\s+app_private\.runtime_config\s+WHERE\s+key\s*=\s*''service_role_key''\s*\)|app_private\.runtime_config_get\(\s*''service_role_key''\s*\))(\s*,\s*''''\s*\))?',
      '', 'gi');

    CONTINUE WHEN v_novo IS NOT DISTINCT FROM v_job.command;

    BEGIN
      EXECUTE 'EXPLAIN ' || v_novo;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION
        'CRON-16: a rotina % (%) ficaria invalida, nada foi alterado: %',
        v_job.jobid, v_job.jobname, SQLERRM;
    END;

    PERFORM cron.alter_job(job_id := v_job.jobid, command := v_novo);
    v_total := v_total + 1;
  END LOOP;

  RAISE NOTICE 'CRON-16: % job(s) editado(s)', v_total;

  SELECT count(*) INTO v_sobra FROM cron.job WHERE command LIKE '%service_role_key%';
  IF v_sobra > 0 THEN
    RAISE WARNING 'CRON-16: % job(s) ainda citam service_role_key (texto nao casou; ficaram intactos)', v_sobra;
  END IF;
END
$cron16$;

COMMIT;