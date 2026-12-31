-- DESFAZER de 20261231242000_auditar_exclusao_de_papel.
-- Devolve log_role_changes e o gatilho sem DELETE (como em producao em 31/12).
-- As linhas de auditoria ja gravadas com action = 'DELETE' NAO sao apagadas:
-- trilha de auditoria nao se altera.
BEGIN;

DO $corpo$
DECLARE
  v_def text;
BEGIN
  v_def := $def$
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
        entity_type, entity_id, action, actor_id, actor_email, old_data, new_data, changed_fields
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
$def$;
  EXECUTE v_def;
END
$corpo$;

REVOKE ALL ON FUNCTION public.log_role_changes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_role_changes() TO authenticated, service_role;

DROP TRIGGER IF EXISTS tr_audit_role_changes ON public.user_roles;
CREATE TRIGGER tr_audit_role_changes
  AFTER INSERT OR UPDATE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.log_role_changes();

COMMIT;