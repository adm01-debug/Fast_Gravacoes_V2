-- VOLTA de 20261231242000_auditar_exclusao_de_papel.sql
--
-- Devolve a trilha de papeis ao estado de producao hoje: a funcao grava NEW
-- (INSERT/UPDATE) e o gatilho so cobre INSERT OR UPDATE, entao exclusao de vinculo
-- em user_roles volta a nao entrar em audit_log.
--
-- Devolve tambem a restritiva e a permissiva de escrita de audit_log, que a
-- 20261231244000 tirou: sem elas a volta deixaria a permissiva "Staff grava
-- audit_log" sozinha e qualquer staff escreveria trilha falsa.

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE POLICY "Staff grava audit_log" ON public.audit_log
  FOR ALL TO authenticated
  USING ((SELECT public.is_staff())) WITH CHECK ((SELECT public.is_staff()));

DROP POLICY IF EXISTS "Deny all changes to audit logs" ON public.audit_log;
CREATE POLICY "Deny all changes to audit logs"
  ON public.audit_log
  AS RESTRICTIVE
  FOR ALL
  TO public
  USING (false);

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
$function$
;

REVOKE ALL ON FUNCTION public.log_role_changes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_role_changes() TO authenticated, service_role;

DROP TRIGGER IF EXISTS tr_audit_role_changes ON public.user_roles;
CREATE TRIGGER tr_audit_role_changes
  AFTER INSERT OR UPDATE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.log_role_changes();

COMMIT;
