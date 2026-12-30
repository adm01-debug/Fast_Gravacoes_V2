-- Etapa 024 (SEG-02): o pedido de redefinição de senha deixa de ser um INSERT
-- direto em tabela aberta. Passa a ser uma função com validação e limite, e o
-- INSERT de anon/authenticated sai da policy.
--
-- Medido antes da correção: POST /rest/v1/password_reset_requests com a chave
-- publishable respondia 201 e gravava qualquer e-mail (texto livre, sem FK).

CREATE OR REPLACE FUNCTION public.request_password_reset(
  p_email text,
  p_requested_by_name text DEFAULT NULL,
  p_expires_days integer DEFAULT 7
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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

  v_expira := now() + make_interval(days => greatest(coalesce(p_expires_days, 7), 1));

  INSERT INTO public.password_reset_requests (user_email, requested_by_name, status, expires_at)
  VALUES (v_email, nullif(btrim(coalesce(p_requested_by_name, '')), ''), 'pending', v_expira)
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('ok', true, 'id', v_id);
END;
$$;

COMMENT ON FUNCTION public.request_password_reset(text, text, integer) IS
'Pedido público de redefinição de senha (etapa 024). Valida o e-mail e recusa um segundo pedido pendente para o mesmo endereço em 24h. Substitui o INSERT direto que era liberado a anon.';

REVOKE ALL ON FUNCTION public.request_password_reset(text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_password_reset(text, text, integer) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Anyone can request password reset" ON public.password_reset_requests;
