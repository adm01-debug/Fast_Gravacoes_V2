-- ---------------------------------------------------------------------------
-- A.8.65 / etapa 287 (BD-11) — `public.create_operator` e SECURITY DEFINER e
-- continuava com EXECUTE para `authenticated`: qualquer pessoa logada, mesmo
-- operador, podia chamar a RPC pelo PostgREST e criar conta com a senha que
-- quisesse. Nenhum caminho do app usa essa RPC — a criacao de operador passa
-- pela edge function `create-operator`, que roda com service_role e valida o
-- papel de coordinator/admin antes de chamar o auth admin.
--
-- A migration 20261204040200 revogou de `anon`/`PUBLIC`, mas nao de
-- `authenticated` (ela existe justamente para RPC do app logado). Aqui a
-- revogacao e cirurgica: so as sobrecargas de `create_operator`.
--
-- Assinatura resolvida por `pg_proc` em vez de escrita a mao: o snapshot de
-- `functions.md` registra `create_operator(_password)` (truncado) e um
-- `REVOKE ... ON FUNCTION` com assinatura errada aborta a migration.
-- Reverter = GRANT EXECUTE ... TO authenticated.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_n int := 0;
  v_sig text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    RAISE NOTICE 'A.8.65: papel authenticated ausente — nada a revogar';
    RETURN;
  END IF;

  FOR v_sig IN
    SELECT p.oid::regprocedure::text
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'create_operator'
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM authenticated', v_sig);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon', v_sig);
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', v_sig);
    v_n := v_n + 1;
  END LOOP;

  IF v_n = 0 THEN
    RAISE NOTICE 'A.8.65: create_operator nao existe neste ambiente — nada a revogar';
  ELSE
    RAISE NOTICE 'A.8.65: EXECUTE revogado em %s sobrecarga(s) de create_operator', v_n;
  END IF;
END $$;
