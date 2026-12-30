CREATE OR REPLACE FUNCTION public.audit_profile_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
    _actor_id UUID := auth.uid();
    _actor_email TEXT;
    _changed TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF OLD.full_name IS DISTINCT FROM NEW.full_name THEN
        _changed := array_append(_changed, 'full_name');
    END IF;
    IF OLD.avatar_url IS DISTINCT FROM NEW.avatar_url THEN
        _changed := array_append(_changed, 'avatar_url');
    END IF;

    IF cardinality(_changed) = 0 THEN
        RETURN NEW;
    END IF;

    IF _actor_id IS NOT NULL THEN
        SELECT email INTO _actor_email FROM auth.users WHERE id = _actor_id LIMIT 1;
    END IF;

    INSERT INTO public.audit_log (
        entity_type, entity_id, action, actor_id, actor_email,
        old_data, new_data, changed_fields
    ) VALUES (
        'profiles',
        NEW.id::text,
        'UPDATE',
        _actor_id,
        _actor_email,
        jsonb_build_object('full_name', OLD.full_name, 'avatar_url', OLD.avatar_url),
        jsonb_build_object('full_name', NEW.full_name, 'avatar_url', NEW.avatar_url),
        _changed
    );

    RETURN NEW;
END;
$function$
