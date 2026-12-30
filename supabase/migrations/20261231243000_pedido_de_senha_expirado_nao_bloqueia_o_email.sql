-- Um pedido pendente com mais de 24h travava o e-mail: a funcao so enxergava os
-- pendentes das ultimas 24h e tentava inserir outro, que batia no indice
-- idx_password_reset_requests_one_pending_per_email (23505). Depois de expirado
-- a tela nao oferece aprovar/rejeitar, entao so um ajuste no banco destravava.
--
-- As duas regras ja declaradas ficam valendo juntas: um pendente por e-mail
-- (indice) e recusa de repeticao em 24h. Passada a janela, o pendente antigo e
-- encerrado como 'rejected' (sem tocar em nome, data ou validade) e o novo
-- pedido entra como INSERT, o unico evento que avisa o gestor no realtime.
-- Mudanca no corpo de 20261223120000: UPDATE antes do INSERT, e o INSERT ganha
-- ON CONFLICT DO NOTHING.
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

  UPDATE public.password_reset_requests
     SET status = 'rejected',
         rejection_reason = 'substituído por novo pedido'
   WHERE user_email = v_email
     AND status = 'pending'
     AND created_at <= now() - v_janela;

  INSERT INTO public.password_reset_requests (user_email, requested_by_name, status, expires_at)
  VALUES (v_email, nullif(btrim(coalesce(p_requested_by_name, '')), ''), 'pending', v_expira)
  ON CONFLICT (user_email) WHERE status = 'pending' DO NOTHING
  RETURNING id INTO v_id;

  -- Outra chamada simultanea acabou de criar o pendente.
  IF v_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'pendente');
  END IF;

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$function$;
