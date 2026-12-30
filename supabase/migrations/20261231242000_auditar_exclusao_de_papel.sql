-- Exclusao de vinculo em user_roles nao entrava em audit_log:
-- `tr_audit_role_changes` era AFTER INSERT OR UPDATE, entao a remocao de acesso
-- nao podia ser rastreada ate a pessoa afetada.
--
-- Correcao: o gatilho passa a cobrir DELETE e `log_role_changes` grava a linha
-- apagada em old_data (action 'DELETE', ja aceita por audit_log_action_check).
-- INSERT e UPDATE continuam gravando o mesmo que antes. Mesmo SECURITY DEFINER,
-- search_path e grants da definicao vigente (20261221100000).
--
-- Idempotente. Forward-only. Nao toca em dado.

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
        CASE WHEN TG_OP = 'DELETE' THEN OLD.user_id ELSE NEW.user_id END::text,
        CASE TG_OP WHEN 'INSERT' THEN 'CREATE' ELSE TG_OP END,
        actor_id,
        actor_email,
        CASE WHEN TG_OP <> 'INSERT' THEN row_to_json(OLD)::jsonb ELSE NULL END,
        CASE WHEN TG_OP <> 'DELETE' THEN row_to_json(NEW)::jsonb ELSE NULL END,
        CASE WHEN TG_OP = 'UPDATE' THEN ARRAY['role', 'is_active'] ELSE ARRAY['all'] END
    );
    RETURN NULL; -- gatilho AFTER: o retorno e ignorado
END;
$function$;

REVOKE ALL ON FUNCTION public.log_role_changes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_role_changes() TO authenticated, service_role;

DROP TRIGGER IF EXISTS tr_audit_role_changes ON public.user_roles;
CREATE TRIGGER tr_audit_role_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION public.log_role_changes();
