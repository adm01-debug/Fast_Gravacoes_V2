-- DESFAZER de 20261231230000_push_pendente_com_segredo_das_rotinas.sql
--
-- A correcao passou o disparo do push a mandar o segredo das rotinas ao inves da
-- chave de servico. Este arquivo volta dispatch_pending_push para a definicao que
-- esta em producao (lida com pg_get_functiondef) e devolve da fila os avisos que a
-- correcao marcou como expirados, que cada linha guardou em data->>'status_antes'.
-- A coluna e o gatilho acrescentados pela correcao ficam: nao atrapalham a versao antiga.

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.dispatch_pending_push()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'app_private', 'pg_temp'
AS $function$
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
$function$


UPDATE public.push_notifications
   SET status = data->>'status_antes',
       error_message = NULL
 WHERE data->>'alarme_falso' = 'fila parada ate 27/12/2026: nao enviado ao celular'
   AND data->>'status_antes' IS NOT NULL;

COMMIT;
