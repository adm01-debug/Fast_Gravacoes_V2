CREATE OR REPLACE FUNCTION public.record_server_failure(p_email text, p_ip text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
    v_email        text := lower(btrim(p_email));
    v_max          int  := 5;
    v_attempts     int;
    v_count        int;
    v_locked_until timestamptz;
    v_minutes      int;
BEGIN
    IF v_email IS NULL OR v_email = '' THEN
        RAISE EXCEPTION 'Email obrigatório' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.login_lockouts AS l (identifier, identifier_type, failed_attempts, last_failed_at)
    VALUES (v_email, 'email', 1, now())
    ON CONFLICT (identifier, identifier_type) DO UPDATE
        SET failed_attempts = l.failed_attempts + 1,
            last_failed_at  = now();

    SELECT failed_attempts, lockout_count
      INTO v_attempts, v_count
      FROM public.login_lockouts
     WHERE identifier = v_email AND identifier_type = 'email';

    IF v_attempts >= v_max THEN
        v_minutes := LEAST(1 * (2 ^ v_count)::int, 24 * 60);

        UPDATE public.login_lockouts
           SET locked_until  = now() + make_interval(mins => v_minutes),
               lockout_count = lockout_count + 1,
               failed_attempts = 0
         WHERE identifier = v_email AND identifier_type = 'email'
        RETURNING locked_until INTO v_locked_until;
    END IF;

    IF p_ip IS NOT NULL AND p_ip <> '' THEN
        UPDATE public.login_lockouts
           SET failed_attempts = failed_attempts + 1,
               last_failed_at  = now()
         WHERE identifier = p_ip AND identifier_type = 'ip';
    END IF;

    RETURN jsonb_build_object(
        'recorded',          true,
        'locked',            v_locked_until IS NOT NULL,
        'failed_attempts',   CASE WHEN v_locked_until IS NULL THEN v_attempts ELSE 0 END,
        'attempts_remaining', CASE WHEN v_locked_until IS NULL THEN GREATEST(v_max - v_attempts, 0) ELSE 0 END,
        'lockout_minutes',   CASE WHEN v_locked_until IS NULL THEN 0 ELSE v_minutes END
    );
END;
$function$
