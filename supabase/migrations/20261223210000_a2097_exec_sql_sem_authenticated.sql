-- A.20.97 (regressão desde 05/12) — exec_sql volta a ser executável por qualquer
-- usuário logado.
--
-- 20260905120000_revoke_exec_sql_public_access.sql tirou o EXECUTE de
-- PUBLIC, anon **e authenticated** de public.exec_sql(text), porque a função é
-- do Supabase-MCP: roda SQL arbitrário com SECURITY DEFINER (owner postgres),
-- então expô-la via PostgREST /rest/v1/rpc/exec_sql a qualquer sessão anula
-- RLS e RBAC do sistema inteiro (inclusive auth.users).
--
-- Três meses depois, 20261203170000_f236_revogar_anon_funcoes_privilegiadas.sql
-- abre um laço em pg_proc que faz, para toda função de public exceto
-- get_public_tracking:
--
--     GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role
--
-- O laço não tem lista de exceções para helpers administrativos, então devolveu
-- o EXECUTE de exec_sql para authenticated. A intenção da f236 era corrigir o
-- privilégio de anon; o efeito colateral foi reabrir a escalada para quem está
-- logado — e hoje 100% dos usuários do app estão logados.
--
-- Correção: revogar de novo de authenticated (e de PUBLIC/anon, por segurança,
-- caso algum ambiente não tenha aplicado a f236), preservando service_role, que
-- é o papel que roda migração e manutenção.
--
-- Idempotente: REVOKE de privilégio inexistente não dá erro, e o bloco só age
-- quando a assinatura exec_sql(text) existe (banco limpo não tem o helper).

DO $$
BEGIN
  -- `to_regprocedure`, e nao `pg_get_function_identity_arguments(...) = 'text'`: esta ultima
  -- devolve 'query text' (com o nome do argumento), e o bloco nunca agia.
  IF to_regprocedure('public.exec_sql(text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.exec_sql(text) FROM PUBLIC;
    REVOKE EXECUTE ON FUNCTION public.exec_sql(text) FROM anon;
    REVOKE EXECUTE ON FUNCTION public.exec_sql(text) FROM authenticated;
    GRANT  EXECUTE ON FUNCTION public.exec_sql(text) TO service_role;
<<<<<<< HEAD

    -- Trava a regressão: qualquer laço futuro em pg_proc que conceda EXECUTE em
    -- massa a authenticated precisa excluir os helpers administrativos. Os testes
    -- de regressão de RLS (rls-regression) consultam has_function_privilege e
    -- passam a cobrir esta condição.
=======
>>>>>>> origin/claude/fix-cron-enfileirador-261226-1835
    COMMENT ON FUNCTION public.exec_sql(text) IS
      'Helper administrativo do Supabase-MCP. SECURITY DEFINER com SQL livre: NUNCA conceder EXECUTE a anon ou authenticated (A.20.97).';
  ELSE
    RAISE NOTICE 'exec_sql(text) não existe neste banco — nada a revogar (ok em banco limpo).';
  END IF;
END
$$;
<<<<<<< HEAD
=======

-- Trava a regressão: qualquer laço futuro em pg_proc que conceda EXECUTE em
-- massa a authenticated precisa excluir os helpers administrativos. Os testes de
-- regressão de RLS (rls-regression) consultam has_function_privilege e passam a
-- cobrir esta condição.
>>>>>>> origin/claude/fix-cron-enfileirador-261226-1835
