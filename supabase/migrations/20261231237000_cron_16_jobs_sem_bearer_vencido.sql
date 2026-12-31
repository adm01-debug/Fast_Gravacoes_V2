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
-- Esta migration EDITA o comando que esta la, tirando somente o par
-- Authorization/Bearer e mantendo todo o resto (URL, corpo, timeout e
-- x-cron-secret). Nao chuta comando novo: se o texto nao casar, o job fica
-- intacto e o aviso aparece no fim. Nao cria, apaga nem reagenda job.
--
-- Provado contra os 16 comandos reais de producao: 16/16 sem a chave, com
-- x-cron-secret, parenteses e aspas fechados.
--
-- Idempotente: job ja sem a chave nao e tocado.
-- Rollback: nao reconstroi o Bearer (a chave antiga nao deve voltar).
-- ============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $cron16$
DECLARE
  v_mudados int := 0;
  v_sobra int;
BEGIN
  UPDATE cron.job j
     SET command = regexp_replace(
           regexp_replace(
             j.command,
             -- forma com coalesce(...) e SELECT de runtime_config
             ',\s*''Authorization''\s*,\s*''Bearer\s''\s*\|\|\s*coalesce\(\s*\(\s*SELECT\s+value\s+FROM\s+app_private\.runtime_config\s+WHERE\s+key\s*=\s*''service_role_key''\s*\)\s*,\s*''''\s*\)',
             '', 'gi'),
           -- forma com runtime_config_get(...) e/ou sem coalesce
           ',\s*''Authorization''\s*,\s*''Bearer\s''\s*\|\|\s*(coalesce\(\s*)?(\(\s*SELECT\s+value\s+FROM\s+app_private\.runtime_config\s+WHERE\s+key\s*=\s*''service_role_key''\s*\)|app_private\.runtime_config_get\(\s*''service_role_key''\s*\))(\s*,\s*''''\s*\))?',
           '', 'gi')
   WHERE j.command LIKE '%service_role_key%';

  GET DIAGNOSTICS v_mudados = ROW_COUNT;
  RAISE NOTICE 'CRON-16: % job(s) editado(s)', v_mudados;

  SELECT count(*) INTO v_sobra FROM cron.job WHERE command LIKE '%service_role_key%';
  IF v_sobra > 0 THEN
    RAISE WARNING 'CRON-16: % job(s) ainda citam service_role_key (texto nao casou; ficaram intactos)', v_sobra;
  END IF;
END
$cron16$;

COMMIT;