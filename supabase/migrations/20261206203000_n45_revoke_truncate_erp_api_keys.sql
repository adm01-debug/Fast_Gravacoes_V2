-- N45 — a tabela `erp_api_keys` existe em producao (criada por
-- 20261125170000_restore_erp_api_keys.sql) e recebeu, por heranca do GRANT
-- padrao do schema, EXECUTE de DELETE/INSERT/REFERENCES/SELECT/TRIGGER/
-- TRUNCATE/UPDATE para `authenticated`. A migration f062 revogou tudo de
-- `anon` e reconcedeu SELECT/INSERT/UPDATE/DELETE a `authenticated`, mas
-- GRANT nao retira: TRUNCATE, REFERENCES e TRIGGER continuavam concedidos.
--
-- TRUNCATE e o que mais preocupa: nao passa por RLS e nao pode ser filtrado
-- por policy. O PostgREST nao expoe TRUNCATE, entao a exploracao exigiria
-- outra via de SQL; mesmo assim, uma tabela de credenciais nao deve carregar
-- privilegio que ninguem usa.
--
-- Idempotente: REVOKE de privilegio inexistente e no-op.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'erp_api_keys')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.erp_api_keys FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'erp_api_keys')
     AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON public.erp_api_keys FROM anon;
  END IF;
END $$;
