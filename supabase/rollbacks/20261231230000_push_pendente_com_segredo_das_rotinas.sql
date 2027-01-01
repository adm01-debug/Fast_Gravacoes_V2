-- Volta da 20261231230000 (push pendente com segredo das rotinas).
-- Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- 1. dispatch_pending_push volta ao corpo literal da 20261209164000;
-- 2. o gatilho e a coluna mexido_pelo_app saem;
-- 3. a rotina volta ao comando antigo;
-- 4. os avisos que venceram por fila parada voltam para 'pending' (o codigo antigo),
--    como o proprio VOLTA da migration manda.
-- ATENCAO: com a edge nova no ar, o aviso volta a receber 401 da chave antiga.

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

DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RETURN;
  END IF;
  PERFORM cron.alter_job(
            job_id := j.jobid,
            command := $c$SELECT public.dispatch_pending_push()$c$)
     FROM cron.job j
    WHERE j.jobname = 'dispatch-pending-push-every-minute';
END
$$;

DROP TRIGGER IF EXISTS push_notifications_marca_quem_escreveu ON public.push_notifications;
DROP FUNCTION IF EXISTS public.push_notifications_marca_quem_escreveu();
ALTER TABLE public.push_notifications DROP COLUMN IF EXISTS mexido_pelo_app;

UPDATE public.push_notifications
   SET status = 'pending',
       error_message = NULL
 WHERE status = 'expired'
   AND error_message = 'fila parada ate 27/12/2026: nao enviado ao celular';

COMMIT;
