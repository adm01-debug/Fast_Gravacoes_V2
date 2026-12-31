-- Desfaz 20261231100000_at47_restaurar_job_arquivado_transacional.
--
-- Tira a funcao restaurar_job_arquivado e a tabela que guarda a copia do que foi
-- restaurado. A coluna dispatch_deadline de archived_jobs fica: e DATE sem
-- padrao, nao muda nenhum comportamento sozinha, e apaga-la perderia o dado se
-- alguma OS ja tiver sido restaurada.
--
-- ATENCAO: as OS restauradas depois desta migration estao em jobs. Apagar
-- archived_jobs_restauradas apaga a unica copia do pacote original delas.
-- Confira antes: SELECT count(*) FROM public.archived_jobs_restauradas;
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

DO $guarda$
DECLARE
  v_n bigint;
BEGIN
  IF to_regclass('public.archived_jobs_restauradas') IS NOT NULL THEN
    EXECUTE 'SELECT count(*) FROM public.archived_jobs_restauradas' INTO v_n;
    IF v_n > 0 THEN
      RAISE EXCEPTION
        'desfazer recusado: % OS restaurada(s) tem o pacote original so nesta tabela. Nada foi apagado.', v_n
        USING HINT = 'exporte public.archived_jobs_restauradas antes de decidir';
    END IF;
  END IF;
END
$guarda$;

DROP FUNCTION IF EXISTS public.restaurar_job_arquivado(uuid);
DROP TABLE IF EXISTS public.archived_jobs_restauradas;

COMMIT;
