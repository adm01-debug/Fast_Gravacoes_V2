-- Volta da 20261231260000: remove a tabela abc_settings (a configuracao de fator de mao de obra).
\set ON_ERROR_STOP on
BEGIN;
DROP POLICY IF EXISTS "Authenticated users can view abc settings" ON public.abc_settings;
DROP POLICY IF EXISTS "Coordination can change abc settings" ON public.abc_settings;
DROP TABLE IF EXISTS public.abc_settings;
DROP INDEX IF EXISTS public."abc_settings_pkey";
COMMIT;
