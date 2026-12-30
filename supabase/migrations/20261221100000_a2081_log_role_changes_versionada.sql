-- ---------------------------------------------------------------------------
-- A.20.81 / A1338 — versiona `public.log_role_changes()` e o gatilho
-- `tr_audit_role_changes` (public.user_roles).
--
-- Medido em producao (uoujzvpecohinketylud) em 21/12/2026:
--   - `log_role_changes()` existe, e SECURITY DEFINER, search_path=public,
--     e so definida em producao — nunca houve CREATE FUNCTION em migration;
--   - `tr_audit_role_changes` e AFTER INSERT OR UPDATE ON public.user_roles,
--     habilitado (`tgenabled='O'`), e tambem so existe em producao;
--   - em banco recriado do zero, o gatilho nao existe: mudanca de papel nao
--     gera registro em audit_log (a auditoria de papeis some sem erro).
--
-- O corpo abaixo e a copia literal de `pg_get_functiondef` de producao.
-- O check de `audit_log.action` ja aceita 'CREATE' desde 20260513122414, e
-- `tr_audit_log_hashing` (BEFORE INSERT) preenche `hash`/`previous_hash`.
--
-- Idempotente: reexecutar nao altera nada. Nao remove nem renomeia nada.
-- `exec_sql` e `create_operator` ficam de fora de proposito — ver
-- docs/estado/a2081-funcoes-sem-migration.md.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.log_role_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    actor_id uuid;
    actor_email text;
BEGIN
    actor_id := auth.uid();
    SELECT email INTO actor_email FROM auth.users WHERE id = actor_id;

    INSERT INTO public.audit_log (
        entity_type,
        entity_id,
        action,
        actor_id,
        actor_email,
        old_data,
        new_data,
        changed_fields
    ) VALUES (
        'user_role',
        NEW.user_id::text,
        CASE WHEN TG_OP = 'INSERT' THEN 'CREATE' ELSE 'UPDATE' END,
        actor_id,
        actor_email,
        CASE WHEN TG_OP = 'UPDATE' THEN row_to_json(OLD)::jsonb ELSE NULL END,
        row_to_json(NEW)::jsonb,
        CASE WHEN TG_OP = 'UPDATE' THEN ARRAY['role', 'is_active'] ELSE ARRAY['all'] END
    );
    RETURN NEW;
END;
$function$;

-- Mesmo ACL de producao: anon/PUBLIC fora, authenticated e service_role podem
-- executar. Funcao de trigger nao e exposta como RPC pelo PostgREST.
REVOKE ALL ON FUNCTION public.log_role_changes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_role_changes() TO authenticated, service_role;

DO $$
BEGIN
  IF to_regclass('public.user_roles') IS NULL THEN
    RAISE NOTICE 'A.20.81: public.user_roles ausente — gatilho de auditoria nao criado';
    RETURN;
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_trigger t
    WHERE t.tgname = 'tr_audit_role_changes'
      AND t.tgrelid = 'public.user_roles'::regclass
  ) THEN
    EXECUTE 'CREATE TRIGGER tr_audit_role_changes
             AFTER INSERT OR UPDATE ON public.user_roles
             FOR EACH ROW EXECUTE FUNCTION public.log_role_changes()';
    RAISE NOTICE 'A.20.81: tr_audit_role_changes criado em public.user_roles';
  ELSE
    RAISE NOTICE 'A.20.81: tr_audit_role_changes ja existe em public.user_roles — mantido';
  END IF;
END $$;
