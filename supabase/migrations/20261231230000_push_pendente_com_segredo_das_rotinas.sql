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
--      Central do app, com a data original, e quem ja leu continua com "lido";
--   4. a chamada passa pelo enfileirador da 20261231215000, e o comando da rotina diz qual funcao
--      ela chama: se o envio voltar a ser recusado, o monitor avisa, em vez de os avisos vencerem
--      calados;
--   5. `mexido_pelo_app`: o banco marca toda linha criada ou alterada por usuario do app, e a edge
--      so manda para grupo do WhatsApp aviso que veio do sistema. Sem isso, um operador escreveria
--      um aviso para si apontando um grupo, e o texto dele sairia para o grupo.
--
-- ORDEM: vale com a edge desta mesma entrega. Se a edge antiga ainda estiver no ar, segue o 401 de
-- hoje, sem envio nenhum.
--
-- VOLTA:
--   1. reaplicar o CREATE FUNCTION da 20261209164000; a coluna e o gatilho podem ficar;
--   2. SELECT cron.alter_job(job_id := jobid, command := 'SELECT public.dispatch_pending_push()')
--        FROM cron.job WHERE jobname = 'dispatch-pending-push-every-minute';
--   3. UPDATE public.push_notifications SET status = 'pending', error_message = NULL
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

  PERFORM app_private.enfileirar_cron(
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

-- O monitor acha a rotina pelo nome da funcao que esta no comando. Aqui a chamada fica dentro da
-- funcao do banco, entao o nome vai no comentario do comando.
DO $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN
    RETURN;   -- banco sem pg_cron (ensaio do zero na CI, banco local)
  END IF;
  PERFORM cron.alter_job(
            job_id := j.jobid,
            command := $c$SELECT public.dispatch_pending_push() /* functions_base_url() || '/send-push-notification' */$c$)
     FROM cron.job j
    WHERE j.jobname = 'dispatch-pending-push-every-minute';
END
$$;

-- Quem escreveu o aviso? O papel da conexao diz: pela API do app e `authenticated` ou `anon`; o
-- sistema grava como dono do banco ou service_role. O gatilho roda com o papel de quem escreve
-- (SECURITY INVOKER de proposito) e o usuario nao consegue desmarcar.
ALTER TABLE public.push_notifications ADD COLUMN IF NOT EXISTS mexido_pelo_app boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.push_notifications.mexido_pelo_app IS
  'Linha criada ou alterada por usuario do app. Marcada pelo banco; aviso assim nao vai para grupo do WhatsApp.';

CREATE OR REPLACE FUNCTION public.push_notifications_marca_quem_escreveu()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    NEW.mexido_pelo_app := true;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.push_notifications_marca_quem_escreveu() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS push_notifications_marca_quem_escreveu ON public.push_notifications;
CREATE TRIGGER push_notifications_marca_quem_escreveu
  BEFORE INSERT OR UPDATE ON public.push_notifications
  FOR EACH ROW EXECUTE FUNCTION public.push_notifications_marca_quem_escreveu();

UPDATE public.push_notifications
   SET status = 'expired',
       error_message = 'fila parada ate 27/12/2026: nao enviado ao celular'
 WHERE status IN ('pending', 'sending')
   AND created_at < '2026-12-27T12:00:00Z'
   AND data->>'type' IS DISTINCT FROM 'cron_email_sent';

COMMIT;
