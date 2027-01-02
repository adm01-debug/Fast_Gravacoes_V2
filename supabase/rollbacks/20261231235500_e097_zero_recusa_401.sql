-- Volta da 20261231235500 (E097). Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Repoe public.dispatch_pending_push() exatamente como estava em producao em 31/12/2026:
-- net.http_post direto, com Authorization: Bearer <service_role_key do runtime_config> e 5 s.
-- ATENCAO: religa a recusa 401 de um pedido por minuto. O motivo da volta e desfazer, nao consertar.

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.dispatch_pending_push()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app_private, pg_temp
AS $$
DECLARE
  v_base_url text;
  v_service_key text;
BEGIN
  v_base_url := coalesce(app_private.functions_base_url(), '');
  IF v_base_url = '' THEN
    RAISE EXCEPTION 'functions_base_url vazio — push pendente nao despachado'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT rc.value INTO v_service_key FROM app_private.runtime_config rc WHERE rc.key = 'service_role_key';
  IF coalesce(v_service_key, '') = '' THEN
    RAISE EXCEPTION 'service_role_key ausente em app_private.runtime_config — push pendente nao despachado'
      USING ERRCODE = 'P0001';
  END IF;

  -- Nada a fazer (e nenhuma chamada HTTP) quando nao ha aviso pendente recente.
  -- Inclui linhas presas em 'sending' ha mais de 10 min (execucao interrompida):
  -- a edge function as devolve para a fila.
  IF NOT EXISTS (
    SELECT 1 FROM public.push_notifications
     WHERE user_id IS NOT NULL
       AND created_at > now() - interval '2 days'
       AND (
         status = 'pending'
         OR (status = 'sending' AND sent_at < now() - interval '10 minutes')
       )
  ) THEN
    RETURN;
  END IF;

  PERFORM net.http_post(
    url := v_base_url || '/send-push-notification?mode=dispatch_pending',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_service_key
    ),
    body := '{}'::jsonb
  );
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_pending_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_pending_push() TO service_role;

-- O COMMENT volta ao texto de 20261209164000_g18_despacha_push_pendente.sql: sem ele, a
-- funcao antiga continuaria descrita como E097 ("nao envia mais a service_role_key"), o que
-- passa a ser falso depois da volta.
COMMENT ON FUNCTION public.dispatch_pending_push() IS
  'G18: dispara a edge function send-push-notification (mode=dispatch_pending) para as linhas pending de push_notifications. Chamada pelo pg_cron a cada minuto.';

COMMIT;
