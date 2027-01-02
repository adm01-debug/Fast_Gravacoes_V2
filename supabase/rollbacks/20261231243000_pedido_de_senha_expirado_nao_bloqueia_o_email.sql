-- Volta da 20261231243000: request_password_reset ao corpo literal da 20261223120000
-- (teto de 7 dias e recusa de repeticao em 24h, sem encerrar o pendente expirado).
CREATE OR REPLACE FUNCTION public.request_password_reset(p_email text, p_requested_by_name text DEFAULT NULL::text, p_expires_days integer DEFAULT 7)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_email      text := lower(btrim(coalesce(p_email, '')));
  v_existing   uuid;
  v_janela     interval := interval '24 hours';
  v_expira     timestamptz;
  v_id         uuid;
BEGIN
  IF v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' OR length(v_email) > 254 THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'email_invalido');
  END IF;

  SELECT id INTO v_existing
    FROM public.password_reset_requests
   WHERE user_email = v_email
     AND status = 'pending'
     AND created_at > now() - v_janela
   LIMIT 1;

  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'pendente');
  END IF;

  v_expira := now() + make_interval(days => least(greatest(coalesce(p_expires_days, 7), 1), 7));

  INSERT INTO public.password_reset_requests (user_email, requested_by_name, status, expires_at)
  VALUES (v_email, nullif(btrim(coalesce(p_requested_by_name, '')), ''), 'pending', v_expira)
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$function$;
