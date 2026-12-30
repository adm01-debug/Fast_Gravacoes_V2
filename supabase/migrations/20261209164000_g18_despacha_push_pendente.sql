-- G18 / A.10.16 — o aceite do aviso de push já grava `push_subscriptions`, mas
-- nada transformava as linhas `push_notifications` (status 'pending', gravadas
-- por triggers e rotinas) em Web Push: o único chamador de servidor da edge
-- function `send-push-notification` era o `new-device-alert`.
--
-- `public.dispatch_pending_push()` chama a edge function em modo
-- `?mode=dispatch_pending` (só aceita a service role): ela reivindica até 50
-- linhas pendentes dos últimos 2 dias (UPDATE condicional pending -> sending, sem
-- envio duplicado entre execuções simultâneas) e envia aos aparelhos de cada
-- usuário; linha sem aparelho vira 'no_subscription' e continua na Central.
-- O job de pg_cron roda a cada minuto. Mesmo padrão da G16b (TPM): só
-- service_role executa, e o job só é agendado se URL e chaves existirem.
--
-- Forward-only; não altera tabela nem remove objeto.

BEGIN;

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

COMMENT ON FUNCTION public.dispatch_pending_push() IS
  'G18: dispara a edge function send-push-notification (mode=dispatch_pending) para as linhas pending de push_notifications. Chamada pelo pg_cron a cada minuto.';

DO $$
DECLARE
  v_pronto boolean := false;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    RAISE WARNING 'pg_cron indisponivel — despacho de push pendente nao agendado';
    RETURN;
  END IF;

  BEGIN
    SELECT coalesce(app_private.functions_base_url(), '') <> ''
       AND EXISTS (SELECT 1 FROM app_private.runtime_config rc
                    WHERE rc.key = 'service_role_key' AND coalesce(rc.value, '') <> '')
      INTO v_pronto;
  EXCEPTION WHEN others THEN
    v_pronto := false;
  END;

  IF NOT v_pronto THEN
    RAISE WARNING 'url/service_role_key ausentes — despacho de push pendente nao agendado';
    RETURN;
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'dispatch-pending-push-every-minute') THEN
    PERFORM cron.unschedule('dispatch-pending-push-every-minute');
  END IF;
  PERFORM cron.schedule(
    'dispatch-pending-push-every-minute',
    '* * * * *',
    'SELECT public.dispatch_pending_push()'
  );
EXCEPTION WHEN undefined_table OR invalid_schema_name THEN
  RAISE WARNING 'cron/app_private indisponiveis — despacho de push pendente nao agendado';
END;
$$;

COMMIT;
