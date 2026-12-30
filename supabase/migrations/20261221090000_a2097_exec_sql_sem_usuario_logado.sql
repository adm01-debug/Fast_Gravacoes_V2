-- A.20.97 / A.20.98 / A.22b.42: exec_sql deixa de ser executável por usuário logado.
--
-- Sintoma medido no snapshot de produção (docs/contexto/supabase/functions.md:69):
-- public.exec_sql(text) — SECURITY DEFINER, dono postgres, corpo sem checagem de
-- papel — estava com EXECUTE para `authenticated, service_role`. Qualquer usuário
-- logado podia rodar SQL arbitrário como dono do banco via PostgREST
-- (/rest/v1/rpc/exec_sql), inclusive DDL e escrita em auth.users.
--
-- Causa: 20260905120000_revoke_exec_sql_public_access.sql revogou de PUBLIC, anon
-- e authenticated; depois, 20261203170000_f236_revogar_anon_funcoes_privilegiadas.sql
-- (linhas 33-40) devolveu o EXECUTE a `authenticated` em TODAS as funções de public,
-- porque a intenção da f236 era fechar só o anon. A f287/f288
-- (20261204040200) e a remoção de funções mortas (20261206110100) revogaram apenas
-- de anon/PUBLIC, então o grant a authenticated sobreviveu até aqui.
--
-- A função continua existindo: é infraestrutura do gateway MCP (service_role) e
-- docs/agentes/banco.md:69-70 proíbe removê-la. O que fecha é o acesso do usuário
-- final — service_role e o dono (postgres) seguem com EXECUTE.
--
-- Reverter = GRANT EXECUTE ON FUNCTION public.exec_sql(text) TO authenticated.
-- (Não faça: o corpo executa SQL arbitrário sem checar papel.)
--
-- Idempotente e segura em banco limpo: se a função não existir, nada é feito.
DO $$
DECLARE
    r RECORD;
    fechadas int := 0;
BEGIN
    FOR r IN
        SELECT p.oid::regprocedure AS assinatura
        FROM pg_proc p
        WHERE p.pronamespace = 'public'::regnamespace
          AND p.proname = 'exec_sql'
    LOOP
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.assinatura);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.assinatura);
        fechadas := fechadas + 1;
    END LOOP;

    IF fechadas = 0 THEN
        RAISE NOTICE 'exec_sql nao existe neste banco - nada a revogar (ok em banco limpo).';
    ELSE
        RAISE NOTICE 'exec_sql: % assinatura(s) fechada(s) para PUBLIC/anon/authenticated; service_role mantem EXECUTE.', fechadas;
    END IF;
END $$;
