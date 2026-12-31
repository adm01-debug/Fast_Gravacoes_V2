-- ============================================================================
-- CHAVE-16-B: as 16 rotinas do pg_cron perdem o Bearer da chave vencida,
-- funcao por funcao.
--
-- Recado 10649 (coordenador): a 20261231237000 (que tirava o Bearer das 16
-- rotinas de uma vez) saiu da entrega #1427 porque as rotinas chamam funcao
-- que seguia com verify_jwt=true e parariam com 401. Agora a troca vai por
-- funcao: primeiro a funcao ganha verify_jwt=false no supabase/config.toml
-- (e o codigo fecha com requireCronSecret failClosed), publica-se, e so
-- entao a rotina deixa de mandar o Bearer.
--
-- Esta migration acompanha o supabase/config.toml desta entrega: as 12
-- funcoes abaixo passam a verify_jwt=false e cada uma ja fecha sozinha:
--   backup-scheduler          requireCronSecret(req, { failClosed: true })
--   calculate-inventory-intelligence  requireUserOrCronSecret (cron = failClosed)
--   calculate-rankings        requireCronSecret(req, { failClosed: true })
--   cleanup-security-logs     requireCronSecret(req, { failClosed: true })
--   cron-alert-email          requireCronSecret(req, { failClosed: true })
--   cron-cleanup              requireCronSecret(req, { failClosed: true })
--   daily-maintenance-summary autorizarResumo -> requireCronSecret(req, { failClosed: true })
--   health-monitor            requireCronSecret(req, { failClosed: true })
--   metrics-collector         requireCronSecret(req, { failClosed: true })
--   security-alert            requireUserOrCronSecret (cron = failClosed)
--   send-email-report         requireCronSecret(req, { failClosed: true })
--   tpm-notifications         requireCronSecret(req, { failClosed: true })
--
-- PROVA (rotina x funcao x verify_jwt no ar):
--   SELECT c.jobname,
--          regexp_replace(c.command, '.*\|\| ''/([A-Za-z0-9_-]+)''.*', '\1') AS funcao,
--          c.active,
--          (c.command LIKE '%''Authorization''%') AS ainda_manda_bearer
--     FROM cron.job c
--    WHERE c.jobname IN ( ... os 16 nomes abaixo ... )
--    ORDER BY 1;
--   Depois: ainda_manda_bearer = false nas 16; e o config.toml publicado
--   (supabase functions list --remote) mostra verify_jwt=false nas 12 funcoes.
--
-- Vai por rotina (jobname) e nao por "todos os jobs que citam a chave": so
-- mexe nas rotinas que chamam as 12 funcoes desta entrega. As rotinas das 4
-- funcoes da #1427 (auto-promote-jobs, erp-api, send-loss-risk-alert,
-- send-tpm-email) e a da #1423 (send-push-notification) NAO sao tocadas aqui
-- (cada uma vai na sua entrega).
--
-- Usa cron.alter_job(job_id, command := ...) e nao UPDATE cron.job: no
-- Supabase o usuario postgres nao tem UPDATE na tabela cron.job (o ensaio com
-- a conta da producao devolveu 'permission denied for table job').
--
-- EDITA o comando que esta la: tira somente o par Authorization/Bearer e
-- mantem URL, corpo, timeout e x-cron-secret. Nao chuta comando novo. Antes de
-- gravar, confere com EXPLAIN que o comando resultante compila; se nao
-- compilar, aborta sem alterar nada.
--
-- Idempotente: rotina ja sem a chave nao e tocada.
-- Rollback: 20261231238000_cron_sem_bearer_por_funcao_volta.sql
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $chave16b$
DECLARE
  -- Os 16 nomes que a 20261231237000 pretendia atender, agora so os das 12
  -- funcoes desta entrega (funcao -> rotinas que a chamam).
  v_do_dono text[] := ARRAY[
    -- backup-scheduler
    'backup-scheduler-daily',
    -- calculate-inventory-intelligence
    'calculate-inventory-intelligence-daily',
    -- calculate-rankings
    'calculate-rankings-daily',
    'operator-achievements-daily',
    -- cleanup-security-logs
    'cleanup-security-logs-daily',
    -- cron-alert-email
    'cron-alert-email-every-30min',
    -- cron-cleanup
    'cron-cleanup-daily',
    -- daily-maintenance-summary
    'daily-maintenance-summary-daily',
    -- health-monitor
    'health-monitor-every-5min',
    -- metrics-collector
    'metrics-collector-every-5min',
    -- security-alert
    'security-alert-daily',
    -- send-email-report (3 rotinas)
    'send-email-report-daily',
    'send-email-report-weekly',
    'send-email-report-monthly',
    -- tpm-notifications
    'tpm-notifications-daily',
    'tpm-notifications-every-hour'
  ];
  v_job   record;
  v_novo  text;
  v_total integer := 0;
  v_sobra integer;
BEGIN
  -- Banco sem pg_cron (ensaio do zero na CI, banco local): nada a fazer.
  IF to_regclass('cron.job') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'cron' AND p.proname = 'alter_job') THEN
    RAISE NOTICE 'CHAVE-16-B: sem pg_cron neste banco, nada a alterar';
    RETURN;
  END IF;

  FOR v_job IN
    SELECT jobid, jobname, command FROM cron.job
     WHERE jobname = ANY (v_do_dono)
       AND command LIKE '%service_role_key%'
     ORDER BY jobid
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
        'CHAVE-16-B: a rotina % (%) ficaria invalida, nada foi alterado: %',
        v_job.jobid, v_job.jobname, SQLERRM;
    END;

    PERFORM cron.alter_job(job_id := v_job.jobid, command := v_novo);
    v_total := v_total + 1;
  END LOOP;

  RAISE NOTICE 'CHAVE-16-B: % rotina(s) sem o Bearer da chave vencida', v_total;

  -- Prova final: nenhuma das 16 rotinas desta entrega pode ter sobrado com a chave.
  SELECT count(*) INTO v_sobra
    FROM cron.job
   WHERE jobname = ANY (v_do_dono)
     AND command LIKE '%service_role_key%';
  IF v_sobra > 0 THEN
    RAISE WARNING 'CHAVE-16-B: % rotina(s) das 16 ainda citam service_role_key (texto nao casou; ficaram intactas)', v_sobra;
  END IF;
END
$chave16b$;

COMMIT;