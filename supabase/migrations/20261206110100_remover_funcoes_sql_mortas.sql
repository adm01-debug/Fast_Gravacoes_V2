-- Remove as rotinas SQL mortas que qualquer portador da anon key podia chamar.
--
-- Causa raiz da exposicao: em Postgres, CREATE FUNCTION concede EXECUTE a
-- PUBLIC por padrao, e PUBLIC inclui anon. As quatro funcoes abaixo nasceram
-- antes de 20260905120000_revoke_exec_sql_public_access.sql, que so fechou o
-- padrao para funcoes FUTURAS (ALTER DEFAULT PRIVILEGES nao alcanca objeto
-- existente). Por isso o snapshot do banco (docs/contexto/supabase/functions.md)
-- mostra EXECUTE para `anon, authenticated, service_role` mesmo onde a migration
-- original so concedeu a `authenticated` — o anon vem do grant a PUBLIC.
--
-- 1-3) Tres funcoes com corpo vazio (so comentario de intencao, nunca
--      implementadas) e sem nenhum chamador: nao ha .rpc() no front, nenhuma
--      Edge Function, nenhum trigger (triggers.md) e nenhum job de pg_cron
--      (cron.md). Viram DROP: superficie de API publica que nao faz nada.
--      - check_tpm_schedules_notifications()  (20260508122318)
--      - process_tpm_notifications_cron()     (20260508124651)
--      - refresh_operator_rankings(text)      (20260512174926)
--      refresh_operator_rankings nunca populou public.operator_rankings; a
--      tabela fica como esta. O grant explicito a authenticated
--      (20260512213230) morre junto com a funcao.
--
-- 4) packaging_task_sla_status(...) NAO e vazia: tem o calculo de SLA de
--    embalagem completo. Tambem nao tem chamador (o front calcula em
--    src/features/packaging/hooks/usePackagingSettings.ts:60 `computeSla`), mas
--    apagar logica de negocio viva e decisao do dono, nao deste fix. Aqui so se
--    fecha o acesso: REVOKE de PUBLIC/anon/authenticated. Fica disponivel a
--    service_role, que e quem a usaria de dentro do banco.
--
-- Forward-only: desfazer = migration nova. Idempotente e segura em banco limpo
-- (DROP ... IF EXISTS; o REVOKE roda sob guarda de existencia, porque REVOKE em
-- funcao inexistente aborta a migration).

DROP FUNCTION IF EXISTS public.check_tpm_schedules_notifications();
DROP FUNCTION IF EXISTS public.process_tpm_notifications_cron();
DROP FUNCTION IF EXISTS public.refresh_operator_rankings(text);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'packaging_task_sla_status'
      AND pg_get_function_identity_arguments(p.oid) =
          'timestamp with time zone, timestamp with time zone, text, numeric, numeric, numeric, numeric'
  ) THEN
    REVOKE EXECUTE ON FUNCTION public.packaging_task_sla_status(
      timestamp with time zone, timestamp with time zone, text,
      numeric, numeric, numeric, numeric
    ) FROM PUBLIC, anon, authenticated;
  ELSE
    RAISE NOTICE 'packaging_task_sla_status(...) nao existe neste banco — nada a revogar (ok em banco limpo).';
  END IF;
END
$$;
