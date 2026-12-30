-- Replay em banco limpo: 20260514211416 varreu TODAS as funções de public e
-- forçou `search_path = public`, desfazendo o ajuste de 20260510120841 /
-- 20260512213032 que incluíam `extensions` para resolver digest(). Resultado:
-- CREATE FUNCTION ... LANGUAGE sql valida o corpo e o replay aborta em
-- 42883 (function digest(text, unknown) does not exist); os triggers de
-- auditoria também falham em runtime, então qualquer INSERT em tabela
-- auditada (jobs, packaging_tasks, ...) quebra.
--
-- Esta migration é a última palavra sobre o assunto: devolve `extensions` ao
-- search_path de toda função de public que usa digest(). Idempotente e
-- tolerante a banco onde pgcrypto está em public (nada a fazer).
DO $$
DECLARE
    f RECORD;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
        RAISE NOTICE 'schema extensions ausente; pgcrypto deve estar em public, nada a ajustar';
        RETURN;
    END IF;

    FOR f IN
        SELECT p.oid::regprocedure::text AS assinatura,
               p.proconfig
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.prosrc LIKE '%digest(%'
          AND coalesce(array_to_string(p.proconfig, ','), '') NOT LIKE '%extensions%'
        ORDER BY 1
    LOOP
        EXECUTE format(
            'ALTER FUNCTION %s SET search_path = public, extensions, pg_temp',
            f.assinatura
        );
        RAISE NOTICE 'search_path com extensions: %', f.assinatura;
    END LOOP;
END $$;
