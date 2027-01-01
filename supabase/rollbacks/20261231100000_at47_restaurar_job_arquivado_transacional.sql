-- Volta da 20261231100000: remove a funcao. A tabela archived_jobs_restauradas e a coluna
-- archived_jobs.dispatch_deadline podem conter dado gravado depois da aplicacao: so sao
-- removidas quando estao vazias, travando a tabela antes de conferir.
\set ON_ERROR_STOP on
BEGIN;
DO $rb$
BEGIN
  IF to_regprocedure('public.restaurar_job_arquivado(uuid)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.restaurar_job_arquivado(uuid) FROM PUBLIC;
    REVOKE ALL ON FUNCTION public.restaurar_job_arquivado(uuid) FROM anon;
    REVOKE ALL ON FUNCTION public.restaurar_job_arquivado(uuid) FROM authenticated;
    DROP FUNCTION public.restaurar_job_arquivado(uuid);
  END IF;
END
$rb$;

DO $rb$
BEGIN
  IF to_regclass('public.archived_jobs_restauradas') IS NOT NULL THEN
    LOCK TABLE public.archived_jobs_restauradas IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT 1 FROM public.archived_jobs_restauradas) THEN
      RAISE NOTICE 'archived_jobs_restauradas tem linhas de restauracao: tabela mantida (RLS e leitura continuam).';
    ELSE
      DROP POLICY IF EXISTS "Staff le archived_jobs_restauradas" ON public.archived_jobs_restauradas;
      DROP TABLE IF EXISTS public.archived_jobs_restauradas;
      DROP INDEX IF EXISTS public."idx_archived_jobs_restauradas_job";
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'archived_jobs' AND column_name = 'dispatch_deadline'
  ) THEN
    LOCK TABLE public.archived_jobs IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT 1 FROM public.archived_jobs WHERE dispatch_deadline IS NOT NULL) THEN
      RAISE NOTICE 'archived_jobs.dispatch_deadline tem data-limite gravada: coluna mantida.';
    ELSE
      ALTER TABLE public.archived_jobs DROP COLUMN IF EXISTS "dispatch_deadline";
    END IF;
  END IF;
END
$rb$;
COMMIT;
