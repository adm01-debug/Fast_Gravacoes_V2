-- E097: as chamadas automáticas do servidor voltam a ser aceitas (zero recusa 401).
--
-- MEDIDO EM PRODUÇÃO em 31/12/2026 (net._http_response + app_private.cron_http_pedidos +
-- cron.job_run_details): exatamente 1 recusa 401 {"error":"Unauthorized"} por minuto, de 06:55 UTC
-- até agora. Todas caem no mesmo segundo dos jobs HTTP; nenhuma tem pedido vinculado em
-- app_private.cron_http_pedidos, então não vêm de app_private.enfileirar_cron.
--
-- CAUSA: public.dispatch_pending_push() (rotina de cada minuto) chamava a edge
-- send-push-notification por net.http_post DIRETO, passando:
--   Authorization: Bearer <service_role_key guardada em app_private.runtime_config>
-- A função exige a chave de serviço VIGENTE (index.ts:420, `providedKey ===
-- Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")`). A guardada no banco é um JWT antigo do mesmo projeto
-- (ref e role corretos, assinatura de outro momento): o gateway a aceita, mas ela não é a chave do
-- projeto, então a função recusa. Efeito real, além do 401: os avisos de push nunca saem
-- (push_notifications com status 'pending' se acumulando dia após dia; o último 'sent' é de 29/12).
--
-- CONSERTO: a rotina passa a usar a via única das outras 16 (app_private.enfileirar_cron), que
-- resolve `cron_secret` do runtime_config em tempo de execução, e a função passa a aceitar o segredo
-- do cron no modo de despacho. A chave guardada deixa de ser enviada de dentro do banco.
-- O tempo limite sobe de 5 s para 60 s: o despacho consulta todos os aparelhos e 5 s estourava
-- (net._http_response: "Timeout of 5000 ms reached" em todo pedido desse endpoint).
--
-- Só troca o comando da rotina quando ela existe. Idempotente. Nada é apagado. Horário e liga/desliga
-- não mudam. Se `cron_secret` estiver vazio no runtime_config, apenas avisa e mantém o comando atual.
--
-- VOLTA: supabase/rollbacks/20261231235500_e097_zero_recusa_401.sql

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.dispatch_pending_push()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, app_private, pg_temp
AS $$
DECLARE
  v_base_url     text;
  v_cron_secret  text;
BEGIN
  v_base_url := coalesce(app_private.functions_base_url(), '');
  IF v_base_url = '' THEN
    RAISE EXCEPTION 'functions_base_url vazio - push pendente nao despachado'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT rc.value INTO v_cron_secret FROM app_private.runtime_config rc WHERE rc.key = 'cron_secret';
  IF coalesce(v_cron_secret, '') = '' THEN
    RAISE EXCEPTION 'cron_secret ausente em app_private.runtime_config - push pendente nao despachado'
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

  -- Via unica das rotinas HTTP: o segredo vai no cabecalho e o pedido fica vinculado
  -- em app_private.cron_http_pedidos (antes o vinculo nao existia e a recusa era invisivel).
  PERFORM app_private.enfileirar_cron(
    url     := v_base_url || '/send-push-notification?mode=dispatch_pending',
    body    := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', v_cron_secret
    ),
    timeout_milliseconds := 60000
  );
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_pending_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_pending_push() TO service_role;

COMMENT ON FUNCTION public.dispatch_pending_push() IS
  'G18/E097: despacha os avisos pendentes de push_notifications para a edge send-push-notification (mode=dispatch_pending) a cada minuto, pela via unica app_private.enfileirar_cron com x-cron-secret. Nao envia mais a service_role_key guardada no banco.';

COMMIT;