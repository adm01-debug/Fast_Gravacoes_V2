-- Revoga o EXECUTE de public.exec_sql(text) para authenticated.
--
-- Causa: exec_sql e SECURITY DEFINER (owner postgres) e executa SQL arbitrario
-- por fora de RLS/RBAC. O snapshot de contexto mostra execute_api_roles =
-- "authenticated, service_role", ou seja: qualquer usuario logado pode rodar
-- SQL livre via /rest/v1/rpc/exec_sql.
--
-- A 20260905120000 tentou revogar com o predicado
-- pg_get_function_identity_arguments(p.oid) = 'text', que nunca casa: a
-- assinatura real e "query text" (o nome do parametro entra na string). Aquela
-- migration foi um no-op; usamos to_regprocedure, que nao depende do nome.
-- src/test/execSqlSemAuthenticated.test.ts trava a volta.
DO $$
BEGIN
  IF to_regprocedure('public.exec_sql(text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.exec_sql(text) FROM PUBLIC, anon, authenticated;
  ELSE
    RAISE NOTICE 'exec_sql(text) não existe neste banco — nada a revogar (ok em banco limpo).';
  END IF;
END
$$;
