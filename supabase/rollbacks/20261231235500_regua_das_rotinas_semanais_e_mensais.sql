-- Volta da 20261231235500. Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Devolve as duas funcoes ao texto que estava em producao e desfaz a marca dos avisos.
-- Basta: psql -v ON_ERROR_STOP=1 -f <este arquivo>  (a transacao ja esta no arquivo).
BEGIN;

CREATE OR REPLACE FUNCTION public.cron_expected_interval_minutes(_schedule text)
 RETURNS integer
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE
  m TEXT;
  h TEXT;
  n INTEGER;
BEGIN
  IF _schedule IS NULL THEN RETURN NULL; END IF;

  IF _schedule ~ '^@hourly' THEN RETURN 60; END IF;
  IF _schedule ~ '^@daily|^@midnight' THEN RETURN 1440; END IF;
  IF _schedule ~ '^@weekly' THEN RETURN 10080; END IF;

  m := split_part(_schedule, ' ', 1);
  h := split_part(_schedule, ' ', 2);

  -- */N * * * *  -> a cada N minutos
  IF m ~ '^\*/[0-9]+$' THEN
    n := substring(m from 3)::int;
    RETURN GREATEST(n, 1);
  END IF;

  -- * * * * * -> a cada minuto
  IF m = '*' THEN RETURN 1; END IF;

  -- N */H * * * -> a cada H horas
  IF h ~ '^\*/[0-9]+$' THEN
    n := substring(h from 3)::int;
    RETURN GREATEST(n, 1) * 60;
  END IF;

  -- N * * * * -> de hora em hora
  IF h = '*' THEN RETURN 60; END IF;

  -- caso geral: diário
  RETURN 1440;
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

-- Desfaz so a marca que a correcao pos: avisos com 'alarme_falso' = 'regua de rotina rara'.
-- Os que ja estavam lidos antes (sem 'status_antes') ficam como estao.
DO $desfaz_avisos$
BEGIN
  -- Banco sem a Central de avisos (ensaio do zero): nao ha marca para desfazer.
  IF to_regclass('public.push_notifications') IS NULL THEN RETURN; END IF;
  UPDATE public.push_notifications n
     SET status = n.data->>'status_antes',
         data = n.data - 'alarme_falso' - 'status_antes' - 'marcado_em'
   WHERE n.data->>'alarme_falso' = 'regua de rotina rara'
     AND n.data ? 'status_antes'
     AND n.data->>'status_antes' <> 'read';
END
$desfaz_avisos$;

COMMIT;
