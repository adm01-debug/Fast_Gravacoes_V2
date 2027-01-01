-- Volta da 20261231230000: remove a coluna/gatilho de autoria e devolve dispatch_pending_push original.
\set ON_ERROR_STOP on
BEGIN;
DROP TRIGGER IF EXISTS "push_notifications_marca_quem_escreveu" ON public.push_notifications;
DROP FUNCTION IF EXISTS public.push_notifications_marca_quem_escreveu();
ALTER TABLE public.push_notifications DROP COLUMN IF EXISTS "mexido_pelo_app";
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
$function$;
COMMIT;
