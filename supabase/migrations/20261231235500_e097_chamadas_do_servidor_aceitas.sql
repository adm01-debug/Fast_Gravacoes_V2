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
-- So troca o corpo da funcao. Horario, liga/desliga e o comando do job nao mudam: a rotina
-- continua chamando public.dispatch_pending_push() a cada minuto.
--
-- Conferencia de 31/12 (leitura do Opus, banco descartavel) - o que muda aqui:
--  - sem `cron_secret` no runtime_config, a rotina apenas avisa (RAISE WARNING) e nao chama nada;
--    antes dava excecao P0001 a cada minuto, mesmo sem aviso na fila;
--  - aviso 'pending' com mais de 2 dias (o acumulo desde 29/12) nunca entrava no despacho e
--    ficava preso sem erro: agora aciona o despacho, e o total preso sai no log do job;
--  - linha em 'sending' com sent_at nulo (a edge nao preenche ao reivindicar) nunca satisfazia
--    a comparacao com o nulo: agora conta pela hora de criacao/reivindicacao;
--  - chamada dupla: com despacho em andamento (fila do pg_net, ou resposta dos ultimos 60 s),
--    a execucao seguinte nao abre outro despacho da mesma fila.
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
  v_base_url         text;
  v_cron_secret      text;
  v_pendente_recente boolean := false;
  v_pedido_aberto    boolean := false;
  v_presos           bigint;
BEGIN
  -- Nada a fazer (e nenhuma chamada HTTP) quando nao ha aviso pendente recente.
  -- Linha presa em 'sending' conta pela hora em que foi reivindicada e pela criacao:
  -- sent_at nulo (a edge nao preenche ao reivindicar) nunca satisfaz "< now() - 10 min".
  SELECT EXISTS (
    SELECT 1 FROM public.push_notifications
     WHERE user_id IS NOT NULL
       AND (
         (created_at > now() - interval '2 days'
          AND (
            status = 'pending'
            OR (status = 'sending'
                AND coalesce(sent_at, created_at) < now() - interval '10 minutes')
          ))
         -- Acumulo anterior a esta entrega: aviso 'pending' com mais de 2 dias nunca
         -- entrava no despacho e ficava preso sem erro. Agora ele aciona o despacho.
         OR (status = 'pending' AND created_at <= now() - interval '2 days')
       )
  ) INTO v_pendente_recente;
  IF NOT v_pendente_recente THEN
    RETURN;
  END IF;

  -- Segredo conferido so quando ha o que despachar: sem ele a rotina avisa e nao chama,
  -- em vez de falhar a cada minuto com a fila vazia (era o contrato do cabecalho).
  SELECT rc.value INTO v_cron_secret FROM app_private.runtime_config rc WHERE rc.key = 'cron_secret';
  IF coalesce(v_cron_secret, '') = '' THEN
    RAISE WARNING 'cron_secret ausente em app_private.runtime_config - push pendente nao despachado';
    RETURN;
  END IF;

  v_base_url := coalesce(app_private.functions_base_url(), '');
  IF v_base_url = '' THEN
    RAISE WARNING 'functions_base_url vazio - push pendente nao despachado';
    RETURN;
  END IF;

  -- Trava contra execucao sobreposta: o despacho leva ate 60 s (a edge consulta todos os
  -- aparelhos) e o job roda a cada minuto. Pedido em andamento impede o segundo envio da
  -- mesma fila enquanto a edge nao reivindica as linhas.
  BEGIN
    SELECT EXISTS (
      SELECT 1 FROM net.http_request_queue q
       WHERE q.url LIKE '%/send-push-notification?mode=dispatch_pending%'
    ) INTO v_pedido_aberto;

    IF NOT v_pedido_aberto THEN
      -- Queda do banco reconstroi as tabelas do pg_net sem a resposta: resposta mais velha
      -- que o tempo limite do pedido conta como pedido encerrado.
      SELECT EXISTS (
        SELECT 1 FROM net._http_response r
         WHERE r.id IN (
           SELECT q.id FROM net.http_request_queue q
            WHERE q.url LIKE '%/send-push-notification?mode=dispatch_pending%'
         )
           AND r.created > now() - interval '60 seconds'
      ) INTO v_pedido_aberto;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_pedido_aberto := false;
  END;

  IF v_pedido_aberto THEN
    RETURN;
  END IF;

  SELECT count(*) INTO v_presos
    FROM public.push_notifications
   WHERE status = 'pending' AND user_id IS NOT NULL
     AND created_at <= now() - interval '2 days';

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

  -- O acumulo antigo sai visivel no log do job: cada execucao diz quantos avisos com
  -- mais de 2 dias estao na fila, em vez de deixar o numero preso em silencio.
  RAISE LOG 'E097: despacho enfileirado; avisos pending com mais de 2 dias na fila: %', v_presos;
END;
$$;

REVOKE ALL ON FUNCTION public.dispatch_pending_push() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_pending_push() TO service_role;

COMMENT ON FUNCTION public.dispatch_pending_push() IS
  'G18/E097: despacha os avisos pendentes de push_notifications para a edge send-push-notification (mode=dispatch_pending) a cada minuto, pela via unica app_private.enfileirar_cron com x-cron-secret. Nao envia mais a service_role_key guardada no banco.';

COMMIT;