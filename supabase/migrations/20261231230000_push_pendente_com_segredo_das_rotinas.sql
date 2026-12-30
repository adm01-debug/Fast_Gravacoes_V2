-- O envio de avisos ao celular volta a funcionar, sem soltar a fila antiga.
--
-- CAUSA: a rotina de cada minuto se identifica so pela chave de servico guardada em
-- app_private.runtime_config. O projeto trocou de chave: a funcao passou a receber a nova e o banco
-- ficou com a antiga, entao toda chamada responde 401 e nada sai. O segredo das rotinas
-- (cron_secret), que as outras ja mandam, e o mesmo dos dois lados.
--
-- O QUE MUDA:
--   1. dispatch_pending_push() manda tambem o x-cron-secret; a edge passa a aceita-lo;
--   2. aviso que nao saiu em 6 horas vence ('expired') e nao vai mais para o celular. Seis horas e o
--      intervalo em que o monitor repete o aviso se o problema continuar;
--   3. a fila parada ate agora vence de uma vez, sem envio. Nada e apagado: os avisos continuam na
--      Central do app, com a data original, e quem ja leu continua com "lido".
--
-- ORDEM: vale com a edge desta mesma entrega. Se a edge antiga ainda estiver no ar, segue o 401 de
-- hoje, sem envio nenhum.
--
-- VOLTA:
--   1. reaplicar o CREATE FUNCTION da 20261209164000;
--   2. UPDATE public.push_notifications SET status = 'pending', error_message = NULL
--       WHERE status = 'expired' AND error_message = 'fila parada ate 27/12/2026: nao enviado ao celular';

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
  v_cron_secret text;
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

  SELECT rc.value INTO v_cron_secret FROM app_private.runtime_config rc WHERE rc.key = 'cron_secret';
  IF coalesce(v_cron_secret, '') = '' THEN
    RAISE EXCEPTION 'cron_secret ausente em app_private.runtime_config — push pendente nao despachado'
      USING ERRCODE = 'P0001';
  END IF;

  -- Aviso velho nao vira rajada no celular depois de uma parada. Continua na Central.
  -- `cron_email_sent` e marcador de e-mail ja enviado, nao aviso: fica como esta.
  UPDATE public.push_notifications
     SET status = 'expired',
         error_message = 'venceu em 6 horas: nao enviado ao celular'
   WHERE created_at <= now() - interval '6 hours'
     AND data->>'type' IS DISTINCT FROM 'cron_email_sent'
     AND (status = 'pending'
          OR (status = 'sending' AND sent_at < now() - interval '10 minutes'));

  -- Nada a fazer (e nenhuma chamada HTTP) quando nao ha aviso pendente recente.
  -- Inclui linhas presas em 'sending' ha mais de 10 min (execucao interrompida):
  -- a edge function as devolve para a fila.
  IF NOT EXISTS (
    SELECT 1 FROM public.push_notifications
     WHERE user_id IS NOT NULL
       AND created_at > now() - interval '6 hours'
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
      'x-cron-secret', v_cron_secret,
      -- A porta de entrada das funcoes (verify_jwt) ainda exige um JWT do projeto.
      'Authorization', 'Bearer ' || v_service_key
    ),
    body := '{}'::jsonb
  );
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_pending_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_pending_push() TO service_role;

UPDATE public.push_notifications
   SET status = 'expired',
       error_message = 'fila parada ate 27/12/2026: nao enviado ao celular'
 WHERE status IN ('pending', 'sending')
   AND created_at < '2026-12-27T12:00:00Z'
   AND data->>'type' IS DISTINCT FROM 'cron_email_sent';

COMMIT;
