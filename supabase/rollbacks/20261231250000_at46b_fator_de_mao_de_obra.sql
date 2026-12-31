-- Volta da 20261231250000 (AT.46b): abc_settings nao existia antes desta
-- migration (a tabela foi criada por ela). Remove a tabela e suas policies.
DROP POLICY IF EXISTS "Coordination can change abc settings" ON public.abc_settings;
DROP POLICY IF EXISTS "Authenticated users can view abc settings" ON public.abc_settings;
DROP TABLE IF EXISTS public.abc_settings;
