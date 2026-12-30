-- AT.50: o monitor de rotinas volta a saber qual funcao respondeu com erro.
--
-- CAUSA: a rotina chama a edge function pelo pg_net, que apaga o pedido (e a URL) de
-- `net.http_request_queue` ao envia-lo. A resposta fica em `net._http_response` sem dizer de
-- quem e, o JOIN com a fila nao casa nada, e erro 401/500 some da saude das rotinas.
-- Segunda causa: o monitor tirava o nome da funcao do comando como se ele tivesse o endereco
-- por extenso, mas os comandos montam `functions_base_url() || '/nome'`. Nunca casava.
--
-- O QUE MUDA:
--   1. `app_private.cron_http_pedidos`: ao enfileirar, guarda o numero do pedido e a funcao;
--   2. `app_private.enfileirar_cron`: os MESMOS parametros de `net.http_post`. Por isso a troca
--      na rotina e so do nome: endereco, cabecalho, corpo, tempo limite e horario continuam
--      identicos. Falha ao anotar o vinculo nunca impede o envio;
--   3. `get_cron_health` e `snapshot_cron_health` leem o vinculo, com o nome certo da funcao. Partem do corpo que esta em
--      producao, que ja nao apaga historico (20261231210000);
--   4. as rotinas que usam `net.http_post` passam a usar o enfileirador. Cada comando novo e
--      conferido (EXPLAIN, que nao executa) antes de gravar; um invalido aborta tudo.
--
-- Substitui a 20261219220000, nunca aplicada em producao. Nenhum dado e apagado. Idempotente.
--
-- VOLTA (ensaiada):
--   SELECT cron.alter_job(job_id := jobid, command := replace(command,
--     'app_private.enfileirar_cron(', 'net.http_post(')) FROM cron.job
--    WHERE command LIKE '%app_private.enfileirar_cron(%';
--   e recriar get_cron_health (20261205141000) e snapshot_cron_health (20261231210000).
--
-- RLS: `cron_http_pedidos` fica em app_private, fora da API, com RLS ligada e sem acesso do app.
-- SECURITY DEFINER justificado: a rotina roda como dono do banco e grava numa tabela interna.

BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS app_private.cron_http_pedidos (
  request_id bigint PRIMARY KEY,
  funcao     text NOT NULL,
  criado_em  timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE app_private.cron_http_pedidos IS
  'AT.50: qual edge function cada pedido do pg_net chamou. O pg_net apaga a URL ao enviar.';
ALTER TABLE app_private.cron_http_pedidos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON app_private.cron_http_pedidos FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS app_private.enfileirar_cron(text, jsonb);
CREATE OR REPLACE FUNCTION app_private.enfileirar_cron(
  url text,
  body jsonb DEFAULT '{}'::jsonb,
  params jsonb DEFAULT '{}'::jsonb,
  headers jsonb DEFAULT '{"Content-Type": "application/json"}'::jsonb,
  timeout_milliseconds integer DEFAULT 5000
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_id bigint;
BEGIN
  v_id := net.http_post(
    url := enfileirar_cron.url,
    body := enfileirar_cron.body,
    params := enfileirar_cron.params,
    headers := enfileirar_cron.headers,
    timeout_milliseconds := enfileirar_cron.timeout_milliseconds
  );
  -- O numero pode se repetir (as tabelas do pg_net sao refeitas depois de uma queda do banco):
  -- vale sempre o pedido mais novo.
  BEGIN
    INSERT INTO app_private.cron_http_pedidos AS c (request_id, funcao)
    VALUES (v_id, coalesce(app_private.nome_da_funcao_na_url(enfileirar_cron.url), '(desconhecida)'))
    ON CONFLICT (request_id) DO UPDATE SET funcao = excluded.funcao, criado_em = now();
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'AT.50: vinculo do pedido % nao gravado: %', v_id, SQLERRM;
  END;
  RETURN v_id;
END;
$fn$;
COMMENT ON FUNCTION app_private.enfileirar_cron(text, jsonb, jsonb, jsonb, integer) IS
  'AT.50: net.http_post das rotinas agendadas, anotando qual funcao foi chamada.';
REVOKE ALL ON FUNCTION app_private.enfileirar_cron(text, jsonb, jsonb, jsonb, integer) FROM PUBLIC, anon, authenticated;

-- Nome da funcao dentro do comando da rotina: `... || '/nome'`, ou o endereco por extenso.
CREATE OR REPLACE FUNCTION app_private.nome_da_funcao_no_comando(p_comando text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog, pg_temp
AS $fn$
  SELECT coalesce(substring(p_comando from $re$\|\|\s*'/([A-Za-z0-9_-]+)'$re$),
                  app_private.nome_da_funcao_na_url(p_comando))
$fn$;
REVOKE ALL ON FUNCTION app_private.nome_da_funcao_no_comando(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_cron_health()
 RETURNS TABLE(jobid bigint, jobname text, schedule text, active boolean, last_status text, last_run timestamp with time zone, last_duration_ms integer, consecutive_failures integer, last_error text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NOT (public.has_role(auth.uid(), 'coordinator') OR public.has_role(auth.uid(), 'manager')) THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH janela AS (
    SELECT d.runid, d.jobid, d.status, d.start_time, d.end_time, d.return_message
      FROM cron.job_run_details d
     WHERE d.start_time > now() - INTERVAL '7 days'
  ),
  -- As 50 execucoes mais recentes de cada rotina (janela de 7 dias).
  recentes AS (
    SELECT w.*,
           row_number() OVER (PARTITION BY w.jobid
                              ORDER BY w.start_time DESC, w.runid DESC) AS pos
      FROM janela w
  ),
  ultima AS (
    SELECT r.jobid, r.status, r.start_time, r.end_time, r.return_message
      FROM recentes r
     WHERE r.pos = 1
  ),
  -- R8: quando a rotina chama uma edge function por pg_net, o agendador recebe
  -- 200 da fila mesmo que a funcao responda 401/500 -- foi assim que 156 de 156
  -- chamadas ficaram 401 sem ninguem perceber. O veredito real esta em
  -- net._http_response. AT.50: a funcao vem de app_private.cron_http_pedidos, gravada ao
  -- enfileirar; a fila do pg_net so responde por pedido antigo, que ela ainda nao apagou.
  http_falhas AS (
    -- So as seguidas: falhas depois da ultima resposta boa da mesma funcao.
    SELECT h.funcao,
           count(*)::integer AS n,
           max(h.created) AS ultima,
           (array_agg(h.status_code ORDER BY h.created DESC))[1] AS codigo,
           (array_agg(h.error_msg ORDER BY h.created DESC))[1] AS erro
      FROM (
        SELECT x.*, max(x.created) FILTER (WHERE NOT x.falhou) OVER (PARTITION BY x.funcao) AS ultima_boa
          FROM (
            SELECT COALESCE(p.funcao, app_private.nome_da_funcao_na_url(q.url)) AS funcao,
                   r.created, r.status_code, r.error_msg,
                   (r.status_code IS NULL OR r.status_code >= 400 OR COALESCE(r.timed_out, false)) AS falhou
              FROM net._http_response r
              LEFT JOIN app_private.cron_http_pedidos p
                ON p.request_id = r.id AND r.created >= p.criado_em - INTERVAL '1 minute'
              LEFT JOIN net.http_request_queue q ON q.id = r.id
             WHERE r.created > now() - INTERVAL '7 days'
          ) x
         WHERE x.funcao IS NOT NULL
      ) h
     WHERE h.falhou AND (h.ultima_boa IS NULL OR h.created > h.ultima_boa)
     GROUP BY h.funcao
  ),
  -- Falhas consecutivas: execucoes com status diferente de 'succeeded'
  -- anteriores ao primeiro sucesso (as 50 mais recentes). Sem sucesso nas 50,
  -- todas contam. Mesma regra do SUM() OVER antigo, sem subconsulta por rotina.
  falhas AS (
    SELECT r.jobid,
           count(*) FILTER (WHERE ok.ok_pos IS NULL OR r.pos < ok.ok_pos)::integer AS n
      FROM recentes r
      LEFT JOIN (
            SELECT DISTINCT ON (r0.jobid) r0.jobid, r0.pos AS ok_pos
              FROM recentes r0
             WHERE r0.pos <= 50 AND r0.status = 'succeeded'
             ORDER BY r0.jobid, r0.pos
           ) ok ON ok.jobid = r.jobid
     WHERE r.pos <= 50
     GROUP BY r.jobid
  )
  SELECT c.jobid,
         c.jobname::text,
         c.schedule::text,
         c.active,
         u.status::text,
         u.start_time,
         CASE WHEN u.start_time IS NULL THEN NULL
              ELSE COALESCE(GREATEST(0, EXTRACT(EPOCH FROM (u.end_time - u.start_time)) * 1000)::int, 0)
         END,
         -- A falha HTTP conta como ciclo falhado: o card e o alerta já olham
         -- esta coluna, então não é preciso mudar a assinatura da função.
         COALESCE(f.n, 0) + COALESCE(hf.n, 0),
         CASE
           WHEN hf.n IS NOT NULL AND u.status IS NOT DISTINCT FROM 'succeeded'
             THEN left('HTTP ' || COALESCE(hf.codigo::text, 'sem resposta') ||
                       ': ' || COALESCE(hf.erro, 'detalhe nao registrado'), 500)
           WHEN u.status IS DISTINCT FROM 'succeeded'
             THEN left(COALESCE(u.return_message, ''), 500)
         END
    FROM cron.job c
    LEFT JOIN ultima u ON u.jobid = c.jobid
    LEFT JOIN falhas f ON f.jobid = c.jobid
    LEFT JOIN http_falhas hf ON hf.funcao = app_private.nome_da_funcao_no_comando(c.command)
   ORDER BY c.jobid;
END;
$function$;

CREATE OR REPLACE FUNCTION public.snapshot_cron_health()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  inserted INTEGER := 0;
BEGIN
  WITH janela AS (
    SELECT d.runid, d.jobid, d.status, d.start_time, d.end_time, d.return_message
      FROM cron.job_run_details d
     WHERE d.start_time > now() - INTERVAL '7 days'
  ),
  -- As 50 execucoes mais recentes de cada rotina (janela de 7 dias).
  recentes AS (
    SELECT w.*,
           row_number() OVER (PARTITION BY w.jobid
                              ORDER BY w.start_time DESC, w.runid DESC) AS pos
      FROM janela w
  ),
  ultima AS (
    SELECT r.jobid, r.status, r.start_time, r.end_time, r.return_message
      FROM recentes r
     WHERE r.pos = 1
  ),
  -- R8: quando a rotina chama uma edge function por pg_net, o agendador recebe
  -- 200 da fila mesmo que a funcao responda 401/500 -- foi assim que 156 de 156
  -- chamadas ficaram 401 sem ninguem perceber. O veredito real esta em
  -- net._http_response. AT.50: a funcao vem de app_private.cron_http_pedidos, gravada ao
  -- enfileirar; a fila do pg_net so responde por pedido antigo, que ela ainda nao apagou.
  http_falhas AS (
    -- So as seguidas: falhas depois da ultima resposta boa da mesma funcao.
    SELECT h.funcao,
           count(*)::integer AS n,
           max(h.created) AS ultima,
           (array_agg(h.status_code ORDER BY h.created DESC))[1] AS codigo,
           (array_agg(h.error_msg ORDER BY h.created DESC))[1] AS erro
      FROM (
        SELECT x.*, max(x.created) FILTER (WHERE NOT x.falhou) OVER (PARTITION BY x.funcao) AS ultima_boa
          FROM (
            SELECT COALESCE(p.funcao, app_private.nome_da_funcao_na_url(q.url)) AS funcao,
                   r.created, r.status_code, r.error_msg,
                   (r.status_code IS NULL OR r.status_code >= 400 OR COALESCE(r.timed_out, false)) AS falhou
              FROM net._http_response r
              LEFT JOIN app_private.cron_http_pedidos p
                ON p.request_id = r.id AND r.created >= p.criado_em - INTERVAL '1 minute'
              LEFT JOIN net.http_request_queue q ON q.id = r.id
             WHERE r.created > now() - INTERVAL '7 days'
          ) x
         WHERE x.funcao IS NOT NULL
      ) h
     WHERE h.falhou AND (h.ultima_boa IS NULL OR h.created > h.ultima_boa)
     GROUP BY h.funcao
  ),
  falhas AS (
    -- Mesma regra do get_cron_health.
    SELECT r.jobid,
           count(*) FILTER (WHERE ok.ok_pos IS NULL OR r.pos < ok.ok_pos)::integer AS n
      FROM recentes r
      LEFT JOIN (
            SELECT DISTINCT ON (r0.jobid) r0.jobid, r0.pos AS ok_pos
              FROM recentes r0
             WHERE r0.pos <= 50 AND r0.status = 'succeeded'
             ORDER BY r0.jobid, r0.pos
           ) ok ON ok.jobid = r.jobid
     WHERE r.pos <= 50
     GROUP BY r.jobid
  ),
  saude AS (
    SELECT c.jobid,
           c.jobname::text AS jobname,
           c.schedule::text AS schedule,
           c.active,
           u.status::text AS last_status,
           u.start_time AS last_run,
           CASE WHEN u.start_time IS NULL THEN NULL
                ELSE COALESCE(GREATEST(0, EXTRACT(EPOCH FROM (u.end_time - u.start_time)) * 1000)::int, 0)
           END AS last_duration_ms,
           COALESCE(f.n, 0) + COALESCE(hf.n, 0) AS consecutive_failures,
           CASE
             WHEN hf.n IS NOT NULL AND u.status IS NOT DISTINCT FROM 'succeeded'
               THEN left('HTTP ' || COALESCE(hf.codigo::text, 'sem resposta') ||
                         ': ' || COALESCE(hf.erro, 'detalhe nao registrado'), 500)
             WHEN u.status IS DISTINCT FROM 'succeeded'
               THEN left(COALESCE(u.return_message, ''), 500)
           END AS last_error,
           public.cron_expected_interval_minutes(c.schedule) AS v_expected
      FROM cron.job c
      LEFT JOIN ultima u ON u.jobid = c.jobid
      LEFT JOIN falhas f ON f.jobid = c.jobid
      LEFT JOIN http_falhas hf ON hf.funcao = app_private.nome_da_funcao_no_comando(c.command)
  ),
  marcas AS (
    SELECT s.*,
           -- Silenciosa: rotina ativa que nao executa ha mais de 3x o intervalo
           -- esperado (minimo de 30 min de tolerancia).
           (COALESCE(s.active, false)
            AND s.v_expected IS NOT NULL
            AND (s.last_run IS NULL
                 OR s.last_run < now() - make_interval(mins => GREATEST(s.v_expected * 3, 30)))) AS v_stale
      FROM saude s
  ),
  gravado AS (
    INSERT INTO public.cron_health_history (
      jobid, jobname, schedule, active, last_status, last_run,
      last_duration_ms, consecutive_failures, last_error,
      is_stale, expected_interval_minutes
    )
    SELECT m.jobid, m.jobname, m.schedule, m.active, m.last_status, m.last_run,
           m.last_duration_ms, m.consecutive_failures, m.last_error,
           COALESCE(m.v_stale, false), m.v_expected
      FROM marcas m
    RETURNING 1
  ),
  -- Aviso de falha consecutiva (>= 3 ciclos, no maximo 1 a cada 6h por rotina).
  aviso_falha AS (
    INSERT INTO public.push_notifications (user_id, title, body, status, data)
    SELECT DISTINCT ur.user_id,
           'Rotina automatica falhando',
           format('%s falhou %s ciclos consecutivos. Ultimo erro: %s',
                  COALESCE(m.jobname, 'job ' || m.jobid::text),
                  m.consecutive_failures,
                  COALESCE(left(m.last_error, 160), 'sem detalhes')),
           'pending',
           jsonb_build_object(
             'type', 'cron_failure',
             'jobid', m.jobid,
             'jobname', m.jobname,
             'consecutive_failures', m.consecutive_failures,
             'route', '/admin/monitoring',
             'severity', 'critical'
           )
      FROM marcas m
      JOIN public.user_roles ur ON ur.role IN ('coordinator', 'manager') AND ur.is_active = true
     WHERE m.consecutive_failures >= 3
       AND NOT EXISTS (
         SELECT 1 FROM public.push_notifications pn
          WHERE pn.created_at > now() - INTERVAL '6 hours'
            AND pn.data->>'type' = 'cron_failure'
            AND pn.data->>'jobid' = m.jobid::text
       )
    RETURNING 1
  ),
  -- Aviso de rotina silenciosa (no maximo 1 a cada 12h por rotina).
  aviso_silencio AS (
    INSERT INTO public.push_notifications (user_id, title, body, status, data)
    SELECT DISTINCT ur.user_id,
           'Rotina automatica silenciosa',
           format('%s nao executa desde %s (esperado a cada %s min).',
                  COALESCE(m.jobname, 'job ' || m.jobid::text),
                  COALESCE(to_char(m.last_run, 'DD/MM HH24:MI'), 'nunca'),
                  m.v_expected),
           'pending',
           jsonb_build_object(
             'type', 'cron_stale',
             'jobid', m.jobid,
             'jobname', m.jobname,
             'expected_interval_minutes', m.v_expected,
             'route', '/admin/monitoring',
             'severity', 'warning'
           )
      FROM marcas m
      JOIN public.user_roles ur ON ur.role IN ('coordinator', 'manager') AND ur.is_active = true
     WHERE m.v_stale
       AND NOT EXISTS (
         SELECT 1 FROM public.push_notifications pn
          WHERE pn.created_at > now() - INTERVAL '12 hours'
            AND pn.data->>'type' = 'cron_stale'
            AND pn.data->>'jobid' = m.jobid::text
       )
    RETURNING 1
  )
  SELECT count(*) INTO inserted FROM gravado;

  -- Guardar tudo: o apagamento por idade foi retirado desta rotina.

  -- Poda do historico do agendador (etapa 104). Limitada: cabe no timeout e o
  -- excedente e apagado na proxima rodada de 15 min.
  DELETE FROM cron.job_run_details
   WHERE runid IN (
     SELECT runid FROM cron.job_run_details
      WHERE end_time < now() - INTERVAL '30 days'
      LIMIT 5000
   );

  RETURN inserted;
END;
$function$;

DO $at50$
DECLARE
  v_job   record;
  v_novo  text;
  v_total integer := 0;
BEGIN
  -- Banco sem pg_cron (ensaio do zero na CI, banco local): nao ha rotina para trocar.
  IF to_regclass('cron.job') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'cron' AND p.proname = 'alter_job') THEN
    RETURN;
  END IF;
  FOR v_job IN
    SELECT jobid, jobname, command FROM cron.job
     WHERE command LIKE '%net.http_post(%' ORDER BY jobid
  LOOP
    v_novo := replace(v_job.command, 'net.http_post(', 'app_private.enfileirar_cron(');
    -- So SELECT simples pode ser conferido sem executar; o resto fica como esta.
    CONTINUE WHEN btrim(v_novo, E' \t\r\n') !~* '^select\s';
    BEGIN
      EXECUTE 'EXPLAIN ' || v_novo;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'AT.50: rotina % (%) ficaria invalida, nada foi alterado: %', v_job.jobid, v_job.jobname, SQLERRM;
    END;
    PERFORM cron.alter_job(job_id := v_job.jobid, command := v_novo);
    v_total := v_total + 1;
  END LOOP;
  RAISE NOTICE 'AT.50: % rotina(s) passaram a usar app_private.enfileirar_cron', v_total;
END
$at50$;

COMMIT;
