-- Volta da 20261231100000: remove a funcao, a tabela de restauracao e a coluna dispatch_deadline.
\set ON_ERROR_STOP on
BEGIN;
DROP FUNCTION IF EXISTS public.restaurar_job_arquivado(uuid);
DROP POLICY IF EXISTS "Staff le archived_jobs_restauradas" ON public.archived_jobs_restauradas;
DROP TABLE IF EXISTS public.archived_jobs_restauradas;
DROP INDEX IF EXISTS public."idx_archived_jobs_restauradas_job";
ALTER TABLE public.archived_jobs DROP COLUMN IF EXISTS "dispatch_deadline";
COMMIT;
