-- Etapa 012: SECURITY DEFINER sem search_path fixo em QUALQUER schema.
--
-- A migration 20260718200000 varreu só n.spname = 'public'. Escaparam:
--   app_private.runtime_config_get   (nunca coberto — schema fora do filtro)
--   public.auto_reassign_stale_packaging_tasks
--   public.notify_loss_risk
--   public.trigger_auto_promotion
--   public.trigger_send_tpm_email
-- (as quatro públicas foram recriadas por migrations posteriores, sem repetir
-- o SET search_path). Medido em produção em 03/12/2026: exatamente 5 funções.
--
-- search_path fixo impede que um objeto criado em pg_temp por quem chama a
-- função seja resolvido no lugar do original e execute código com o privilégio
-- do dono (escalonamento de privilégio).
--
-- O schema da própria função vai na frente: app_private.* resolve seus vizinhos
-- sem depender de public estar no caminho.

DO $$
DECLARE
    f RECORD;
    novo_caminho text;
BEGIN
    FOR f IN
        SELECT n.nspname AS schema,
               p.proname,
               pg_get_function_identity_arguments(p.oid) AS args,
               p.prosrc
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE p.prosecdef
          AND n.nspname NOT IN ('pg_catalog', 'information_schema')
          AND NOT EXISTS (
              SELECT 1 FROM unnest(COALESCE(p.proconfig, ARRAY[]::text[])) c
              WHERE c LIKE 'search_path=%'
          )
    LOOP
        novo_caminho := CASE
            WHEN f.schema = 'public' THEN 'public, pg_temp'
            ELSE format('%I, public, pg_temp', f.schema)
        END;
        BEGIN
            EXECUTE format(
                'ALTER FUNCTION %I.%I(%s) SET search_path = %s',
                f.schema, f.proname, f.args, novo_caminho
            );
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Falhou ao fixar search_path de %.%(%): %',
                f.schema, f.proname, f.args, SQLERRM;
        END;
    END LOOP;
END $$;