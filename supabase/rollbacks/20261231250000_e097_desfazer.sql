-- Volta da 20261231250000_e097_rotinas_autenticam_com_chave_do_servidor.
-- Fica fora de supabase/migrations para nunca ser aplicada em fila: dentro da pasta
-- de migrations ele rodaria logo depois da correcao e a anularia.
--
-- O que ele faz, e so isto:
--   1. devolve a 'pending' APENAS os avisos que a correcao marcou (lista em
--      app_private.e097_avisos_marcados). Os que ja eram 'expired' antes nao voltam:
--      reabrir 3.907 avisos velhos seria empurrar notificacao de dias atras no celular
--      de todo mundo de uma vez.
--   2. devolve as rotinas ao texto anterior, lido da tabela de guarda abaixo -- nao do
--      texto de hoje. Rotina que nao estava guardada fica como esta.
--   3. religa somente as rotinas que a correcao desligou (lista em e097_rotinas_paradas).
--   4. NAO apaga segredo do vault e NAO apaga a lista de avisos marcados: sem a lista,
--      uma segunda ida e volta devolveria tudo o que estivesse 'expired'. Se a chave
--      antiga tinha de ser restaurada em runtime_config, o que a correcao deixou la
--      continua la: a correcao nao reescreve runtime_config.
--
-- Idempotente: rodar duas vezes nao muda nada na segunda.

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $volta$
DECLARE
  r        record;
  n_avisos bigint := 0;
  n_rotinas integer := 0;
  n_ligadas integer := 0;
BEGIN
  -- 1. Avisos: so os registrados.
  IF to_regclass('app_private.e097_avisos_marcados') IS NOT NULL
     AND to_regclass('public.push_notifications') IS NOT NULL THEN
    WITH back AS (
      UPDATE public.push_notifications p
         SET status = 'pending'
       WHERE p.status = 'expired'
         AND p.id IN (SELECT m.id FROM app_private.e097_avisos_marcados m)
      RETURNING 1
    )
    SELECT count(*) INTO n_avisos FROM back;
    RAISE NOTICE 'E097 desfazer: % aviso(s) voltaram a pending (so os marcados pela correcao)', n_avisos;
  ELSE
    RAISE NOTICE 'E097 desfazer: sem registro de avisos marcados -- nenhum aviso tocado';
  END IF;

  IF to_regclass('cron.job') IS NULL THEN
    RAISE NOTICE 'E097 desfazer: sem pg_cron -- so os avisos foram tratados';
    RETURN;
  END IF;

  -- 2. Rotinas: texto anterior guardado pela correcao.
  IF to_regclass('app_private.e097_rotinas_guardadas') IS NOT NULL THEN
    FOR r IN SELECT g.jobid, g.jobname, g.command FROM app_private.e097_rotinas_guardadas g
    LOOP
      BEGIN
        EXECUTE 'EXPLAIN ' || rtrim(r.command, ';' || chr(10) || chr(13) || ' ');
        PERFORM cron.alter_job(job_id := r.jobid, command := rtrim(r.command, ';' || chr(10) || chr(13) || ' '));
        n_rotinas := n_rotinas + 1;
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'E097 desfazer: rotina % mantida como esta (%)', r.jobname, SQLERRM;
      END;
    END LOOP;
    RAISE NOTICE 'E097 desfazer: % rotina(s) voltaram ao texto anterior', n_rotinas;
  ELSE
    RAISE NOTICE 'E097 desfazer: sem guarda de rotinas -- nenhuma rotina tocada';
  END IF;

  -- 3. Religa o que a correcao desligou.
  IF to_regclass('app_private.e097_rotinas_paradas') IS NOT NULL THEN
    FOR r IN SELECT p.jobid, p.jobname FROM app_private.e097_rotinas_paradas p
    LOOP
      BEGIN
        PERFORM cron.alter_job(job_id := r.jobid, active := true);
        n_ligadas := n_ligadas + 1;
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'E097 desfazer: rotina % nao religou (%)', r.jobname, SQLERRM;
      END;
    END LOOP;
    RAISE NOTICE 'E097 desfazer: % rotina(s) religada(s)', n_ligadas;
  END IF;
END
$volta$;

COMMIT;
