-- R8 (auditoria 2026-11-28, item 1 de Observabilidade) -- cron HTTP invisivel.
--
-- Bug: `net.http_post` devolve 200 assim que o pedido entra na fila, e o
-- agendador marca `succeeded`. Se a edge function responder 401/500, ninguem
-- fica sabendo. Prova do passado: 156 de 156 respostas em `net._http_response`
-- eram 401 (`20261126120000_restore_internal_cron_calls.sql:6`) e a saude das
-- rotinas mostrava tudo verde.
--
-- Correcao: as duas funcoes de saude passam a ler `net._http_response`, casando
-- `net.http_request_queue.url` com o comando da rotina pelo ultimo segmento da
-- URL (o nome da funcao). Resposta >= 400, sem resposta ou expirada vira ciclo
-- falhado, entra em `last_error` como "HTTP <codigo>: <erro>" e dispara o
-- aviso `cron_failure` que ja existe.
--
-- Assinatura preservada: `consecutive_failures` continua sendo a coluna que o
-- painel e o alerta leem, portanto nada do front precisa mudar.

-- Ultimo segmento de uma URL, sem query string. Usado para ligar o pedido
-- enfileirado ao comando da rotina.
-- Nome da edge function chamada por uma rotina. Serve para os dois lados do
-- casamento: recebe a URL enfileirada por pg_net ou o comando SQL de
-- cron.job -- neste segundo caso extrai a primeira URL https presente, porque
-- o ultimo segmento do comando e codigo SQL, nao caminho.
-- Sem extensao de regex no search_path: usa substring com padrao POSIX.

-- AT.50: o casamento com `net.http_request_queue` sozinho nao basta. O pg_net
-- apaga o pedido da fila ao processa-lo e a resposta do banco -- que pode
-- chegar dias depois de um timeout -- perde a URL. Resultado: o JOIN nao casa
-- nada e o monitor volta a ficar cego (provado em Postgres local: 1 resposta
-- gravada, 0 casadas com a fila vazia). Por isso o nome da funcao e gravado no
-- corpo do pedido no momento do enfileiramento (`{"_cron_funcao":"<nome>"}`)
-- e a leitura prefere esse rotulo, caindo para a fila quando o pedido e antigo.
create or replace function app_private.nome_da_funcao_na_url(p_entrada text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $fn$
  with extraido as (
    select coalesce(
             substring(coalesce(p_entrada, '') from 'https?://[^''"[:space:])]+'),
             coalesce(p_entrada, '')
           ) as v_url
  ),
  limpo as (
    select trim(trailing '/' from split_part(v_url, '?', 1)) as v_caminho from extraido
  )
  select nullif(split_part(v_caminho, '/', array_length(string_to_array(trim(both '/' from v_caminho), '/'), 1)), '')
    from limpo
$fn$;

comment on function app_private.nome_da_funcao_na_url(text) is
  'R8: nome da edge function de uma URL ou de um comando de cron (ultimo segmento do caminho).';

revoke all on function app_private.nome_da_funcao_na_url(text) from public, anon, authenticated;

-- Etapa 104 (BD-15): saude das rotinas em UMA passada.
--
-- Problema medido em docs/qa/04-PLANO.md:2021:
--   snapshot_cron_health()  ~7.800 execucoes, 1.255 s acumulados
--   get_cron_health()       ~520 execucoes,   3.565 s acumulados
-- Causa: FOR sobre cron.job com DUAS consultas por rotina em cron.job_run_details;
-- a segunda ainda usava window function sobre TODO o historico do job (o LIMIT 50
-- era aplicado depois do SUM() OVER).
--
-- Correcao: uma janela de 7 dias lida uma vez, 50 execucoes mais recentes por rotina
-- com row_number(), falhas consecutivas calculadas por agregacao (sem subconsulta
-- correlacionada) e a mesma assinatura de retorno de get_cron_health().
-- Acrescenta poda limitada (5.000 linhas por rodada) de cron.job_run_details com
-- mais de 30 dias -- o historico do agendador crescia sem limite.

BEGIN;

-- AT.50: nome da edge function rotulado no corpo do pedido por
-- `app_private.enfileirar_cron`. Lido sem depender da fila do pg_net.
-- `jsonb_array_length` so aceita array, por isso o CASE; `jsonb_typeof`
-- evita erro em corpo que nao e objeto.
create or replace function app_private.funcao_rotulada_no_corpo(p_corpo text)
returns text
language sql
immutable
set search_path = pg_catalog, pg_temp
as $fn$
  select case
           when jsonb_typeof(p_corpo::jsonb) = 'object'
             then nullif(p_corpo::jsonb ->> '_cron_funcao', '')
         end
    where p_corpo is not null
      and btrim(p_corpo) <> ''
      and left(btrim(p_corpo), 1) = '{'
$fn$;

comment on function app_private.funcao_rotulada_no_corpo(text) is
  'AT.50: nome da edge function gravado no corpo do pedido enfileirado pelo cron.';

revoke all on function app_private.funcao_rotulada_no_corpo(text) from public, anon, authenticated;

-- AT.50: unico caminho de enfileiramento do cron. Grava a URL resolvida e o
-- nome da funcao no mesmo comando, para o monitor nao depender da fila.
-- Parametros nomeados `url`/`headers` de proposito: os comandos de cron ja
-- enfileirados chamam `net.http_post(url := ..., headers := ...)` e a troca do
-- nome da funcao no comando (`20261219220000`) precisa continuar valida.
create or replace function app_private.enfileirar_cron(url text, headers jsonb)
returns bigint
language sql
volatile
security definer
set search_path = public, pg_temp
as $fn$
  select net.http_post(
           url := enfileirar_cron.url,
           headers := coalesce(enfileirar_cron.headers, '{}'::jsonb),
           body := jsonb_build_object(
                     '_cron_funcao', app_private.nome_da_funcao_na_url(enfileirar_cron.url)
                   )
         )
$fn$;

comment on function app_private.enfileirar_cron(text, jsonb) is
  'AT.50: enfileira a chamada de uma rotina ja rotulando a funcao no corpo do pedido.';

revoke all on function app_private.enfileirar_cron(text, jsonb) from public, anon, authenticated;
grant execute on function app_private.enfileirar_cron(text, jsonb) to postgres, service_role;

CREATE OR REPLACE FUNCTION public.get_cron_health()
RETURNS TABLE(
  jobid bigint,
  jobname text,
  schedule text,
  active boolean,
  last_status text,
  last_run timestamptz,
  last_duration_ms integer,
  consecutive_failures integer,
  last_error text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
  -- net._http_response. AT.50: a funcao vem do rotulo gravado no corpo do
  -- pedido; a fila e so o caminho antigo (pedido sem rotulo ou ja apagado).
  http_falhas AS (
    SELECT COALESCE(app_private.funcao_rotulada_no_corpo(r.content),
                    app_private.nome_da_funcao_na_url(q.url)) AS funcao,
           count(*)::integer AS n,
           max(r.created) AS ultima,
           (array_agg(r.status_code ORDER BY r.created DESC))[1] AS codigo,
           (array_agg(r.error_msg ORDER BY r.created DESC))[1] AS erro
      FROM net._http_response r
      LEFT JOIN net.http_request_queue q ON q.id = r.id
     WHERE r.created > now() - INTERVAL '7 days'
       AND (r.status_code IS NULL OR r.status_code >= 400 OR r.timed_out)
       AND (COALESCE(app_private.funcao_rotulada_no_corpo(r.content),
                     app_private.nome_da_funcao_na_url(q.url)) IS NOT NULL)
     GROUP BY 1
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
    LEFT JOIN http_falhas hf ON hf.funcao = app_private.nome_da_funcao_na_url(c.command)
   ORDER BY c.jobid;
END;
$$;

COMMENT ON FUNCTION public.get_cron_health() IS
  'Etapa 104: saude ao vivo das rotinas em uma unica passada (janela de 7 dias). Mesmo formato de retorno.';

-- ---------------------------------------------------------------------------
-- snapshot_cron_health: grava o historico (a cada 15 min) -- uma passada.
-- Mantem is_stale/expected_interval_minutes, os avisos de push (cron_failure
-- a cada 6h e cron_stale a cada 12h) e a poda de 90 dias do historico.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.snapshot_cron_health()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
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
  -- net._http_response. AT.50: a funcao vem do rotulo gravado no corpo do
  -- pedido; a fila e so o caminho antigo (pedido sem rotulo ou ja apagado).
  http_falhas AS (
    SELECT COALESCE(app_private.funcao_rotulada_no_corpo(r.content),
                    app_private.nome_da_funcao_na_url(q.url)) AS funcao,
           count(*)::integer AS n,
           max(r.created) AS ultima,
           (array_agg(r.status_code ORDER BY r.created DESC))[1] AS codigo,
           (array_agg(r.error_msg ORDER BY r.created DESC))[1] AS erro
      FROM net._http_response r
      LEFT JOIN net.http_request_queue q ON q.id = r.id
     WHERE r.created > now() - INTERVAL '7 days'
       AND (r.status_code IS NULL OR r.status_code >= 400 OR r.timed_out)
       AND (COALESCE(app_private.funcao_rotulada_no_corpo(r.content),
                     app_private.nome_da_funcao_na_url(q.url)) IS NOT NULL)
     GROUP BY 1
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
      LEFT JOIN http_falhas hf ON hf.funcao = app_private.nome_da_funcao_na_url(c.command)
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

  DELETE FROM public.cron_health_history WHERE captured_at < now() - INTERVAL '90 days';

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
$$;

REVOKE ALL ON FUNCTION public.snapshot_cron_health() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.snapshot_cron_health() TO service_role;

COMMENT ON FUNCTION public.snapshot_cron_health() IS
  'Etapa 104: snapshot em uma passada, avisos de falha/silencio e poda do historico do agendador (30 dias).';

COMMIT;