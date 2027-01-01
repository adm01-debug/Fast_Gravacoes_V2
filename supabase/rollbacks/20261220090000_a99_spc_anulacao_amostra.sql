-- Volta da 20261220090000: remove a anulacao de amostras SPC (colunas, politica e indice).
\set ON_ERROR_STOP on
BEGIN;
REVOKE SELECT, INSERT, UPDATE ON public.spc_measurements FROM authenticated;
DROP POLICY IF EXISTS "Autores anulam amostras SPC" ON public.spc_measurements;
ALTER TABLE public.spc_measurements DROP COLUMN IF EXISTS "void_reason";
ALTER TABLE public.spc_measurements DROP COLUMN IF EXISTS "voided_at";
ALTER TABLE public.spc_measurements DROP COLUMN IF EXISTS "voided_by";
DROP INDEX IF EXISTS public."idx_spc_measurements_ativas";
COMMIT;
