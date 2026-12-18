-- ============================================================================
-- RB-081 (correcao) — RLS das duas bibliotecas declarada de forma ESTATICA
-- ============================================================================
-- Medido em 09/12/2026:
--   * `npm run audit` acusa "alta" em
--     supabase/migrations/20261206210000_rb081_ficha_parametros_e_biblioteca.sql:29
--     (production_inks) e :54 (machine_setting_profiles): "Tabela sem ENABLE ROW
--     LEVEL SECURITY nas migrations".
--   * A RB-081 de fato liga RLS e cria as policies, mas dentro de um
--     `DO $$ ... FOREACH t IN ARRAY[...] ... EXECUTE format('... public.%I', t)`
--     (linhas 83..117). O nome da tabela nunca aparece literal, entao nem a
--     auditoria do repo nem qualquer leitura estatica (incluindo a de quem for
--     revisar) consegue provar que as duas tabelas nascem protegidas. A propria
--     checagem declara esse limite: "Nao ve RLS ativado por SQL dinamico/loop".
--   * A RB-081 **nao esta aplicada**: `git show origin/contexto:docs/contexto/
--     supabase/migrations.md` (coleta de 2026-12-09 07:57 UTC) vai de
--     20261206204500 para 20261206213000, sem 20261206210000, e
--     docs/contexto/supabase/tables/public/ nao tem production_inks.md nem
--     machine_setting_profiles.md. Mesmo assim esta migration **nao edita** a
--     RB-081 (forward-only, docs/agentes/banco.md "Regras de migration" item 4):
--     reafirma o mesmo estado em SQL literal, depois dela na ordem de push.
--
-- O que faz: repete, com o nome das tabelas escrito por extenso, exatamente o
-- estado que a RB-081 pretende — nada e afrouxado e nada novo e concedido.
-- Modelo copiado de public.materials, como esta no banco hoje
-- (docs/contexto/supabase/tables/public/materials.md): leitura para
-- `authenticated` com `public.has_any_active_role()`, escrita so para
-- coordenador via `app_private.has_role(...)`, sem `anon` e sem DELETE
-- (desativar e `is_active = false`).
--
-- Idempotente: ENABLE RLS e REVOKE/GRANT podem repetir, e cada policy tem
-- DROP ... IF EXISTS antes do CREATE. Defensivo: se as tabelas ainda nao
-- existirem (RB-081 marcada como aplicada sem ter rodado), avisa e sai sem
-- derrubar o push; o bloco final reprova a migration se sobrar tabela sem RLS,
-- policy aberta a anon ou policy de escrita permissiva.
-- ============================================================================

DO $$
BEGIN
  IF to_regclass('public.production_inks') IS NULL
     OR to_regclass('public.machine_setting_profiles') IS NULL THEN
    RAISE NOTICE 'RB-081/RLS: production_inks e/ou machine_setting_profiles ainda nao existem; nada a fazer';
  ELSE
  -- -------------------------------------------------------------------------
  -- production_inks
  -- -------------------------------------------------------------------------
  ALTER TABLE public.production_inks ENABLE ROW LEVEL SECURITY;

  REVOKE ALL ON public.production_inks FROM PUBLIC, anon, authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.production_inks TO authenticated;
  GRANT ALL ON public.production_inks TO service_role;

  DROP POLICY IF EXISTS "Active roles can view production_inks" ON public.production_inks;
  CREATE POLICY "Active roles can view production_inks" ON public.production_inks
    FOR SELECT TO authenticated
    USING (public.has_any_active_role());

  DROP POLICY IF EXISTS "Coordinators can insert production_inks" ON public.production_inks;
  CREATE POLICY "Coordinators can insert production_inks" ON public.production_inks
    FOR INSERT TO authenticated
    WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::public.app_role));

  DROP POLICY IF EXISTS "Coordinators can update production_inks" ON public.production_inks;
  CREATE POLICY "Coordinators can update production_inks" ON public.production_inks
    FOR UPDATE TO authenticated
    USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::public.app_role))
    WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::public.app_role));

  -- -------------------------------------------------------------------------
  -- machine_setting_profiles
  -- -------------------------------------------------------------------------
  ALTER TABLE public.machine_setting_profiles ENABLE ROW LEVEL SECURITY;

  REVOKE ALL ON public.machine_setting_profiles FROM PUBLIC, anon, authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.machine_setting_profiles TO authenticated;
  GRANT ALL ON public.machine_setting_profiles TO service_role;

  DROP POLICY IF EXISTS "Active roles can view machine_setting_profiles" ON public.machine_setting_profiles;
  CREATE POLICY "Active roles can view machine_setting_profiles" ON public.machine_setting_profiles
    FOR SELECT TO authenticated
    USING (public.has_any_active_role());

  DROP POLICY IF EXISTS "Coordinators can insert machine_setting_profiles" ON public.machine_setting_profiles;
  CREATE POLICY "Coordinators can insert machine_setting_profiles" ON public.machine_setting_profiles
    FOR INSERT TO authenticated
    WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::public.app_role));

  DROP POLICY IF EXISTS "Coordinators can update machine_setting_profiles" ON public.machine_setting_profiles;
  CREATE POLICY "Coordinators can update machine_setting_profiles" ON public.machine_setting_profiles
    FOR UPDATE TO authenticated
    USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::public.app_role))
    WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::public.app_role));
  END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Prova no proprio banco: a migration reprova se o estado nao ficou como acima.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
  sobra text;
BEGIN
  FOREACH t IN ARRAY ARRAY['production_inks', 'machine_setting_profiles'] LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      CONTINUE;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = t AND c.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'RB-081/RLS: public.% ficou sem ENABLE ROW LEVEL SECURITY', t;
    END IF;

    SELECT string_agg(pol.policyname, ', ') INTO sobra
    FROM pg_policies pol
    WHERE pol.schemaname = 'public'
      AND pol.tablename = t
      AND EXISTS (SELECT 1 FROM unnest(pol.roles) AS papel WHERE papel IN ('anon', 'public'));
    IF sobra IS NOT NULL THEN
      RAISE EXCEPTION 'RB-081/RLS: public.% tem policy aberta a anon/public: %', t, sobra;
    END IF;

    SELECT string_agg(pol.policyname, ', ') INTO sobra
    FROM pg_policies pol
    WHERE pol.schemaname = 'public'
      AND pol.tablename = t
      AND pol.cmd IN ('INSERT', 'UPDATE', 'DELETE', 'ALL')
      AND coalesce(btrim(pol.with_check), 'true') = 'true';
    IF sobra IS NOT NULL THEN
      RAISE EXCEPTION 'RB-081/RLS: public.% tem policy de escrita permissiva: %', t, sobra;
    END IF;
  END LOOP;
END
$$;
