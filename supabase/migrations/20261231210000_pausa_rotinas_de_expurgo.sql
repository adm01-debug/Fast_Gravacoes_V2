-- Pausa as rotinas de expurgo: a regra é guardar tudo, sempre auditável.
-- Nada é apagado, agendamento nenhum é removido e nenhuma tabela muda. Pode rodar mais de uma vez.
--
-- Para religar (só com ordem do dono):
--   SELECT cron.alter_job(jobid, active := true) FROM cron.job
--    WHERE jobname IN ('purge-old-logs-daily', 'cleanup-security-logs-daily', 'cron-cleanup-daily', 'backup-retention-weekly', 'manutencao-poda-leituras-simuladas');
--
-- Rotinas que continuam rodando e só deixam de apagar. Para religar, recriar a função
-- com o trecho retirado abaixo:
--   rollup_cron_p95_daily: DELETE FROM public.cron_p95_daily WHERE day < (now() - INTERVAL '365 days')::date;
--   snapshot_cron_health: DELETE FROM public.cron_health_history WHERE captured_at < now() - INTERVAL '90 days';

DO $pausa$
DECLARE
  r record;
BEGIN
  -- Sem pg_cron (ensaio do zero no CI, banco local) não há o que pausar.
  IF to_regclass('cron.job') IS NULL
     OR NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'cron' AND p.proname = 'alter_job')
     OR NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('cron.job') AND attname = 'active') THEN
    RETURN;
  END IF;
  FOR r IN
    SELECT jobid FROM cron.job
     WHERE active AND jobname IN (
       'purge-old-logs-daily',
       'cleanup-security-logs-daily',
       'cron-cleanup-daily',
       'backup-retention-weekly',
       'manutencao-poda-leituras-simuladas'
     )
  LOOP
    PERFORM cron.alter_job(r.jobid, active := false);
  END LOOP;
END
$pausa$;

CREATE OR REPLACE FUNCTION public.rollup_cron_p95_daily(_days integer DEFAULT 2)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_rows INTEGER := 0;
  r RECORD;
  v_baseline NUMERIC;
  v_drift NUMERIC;
  v_days INTEGER;
  v_already BOOLEAN;
BEGIN
  INSERT INTO public.cron_p95_daily (day, jobid, jobname, samples, p95_ms, avg_ms, max_ms, failure_rate_pct)
  SELECT
    (h.captured_at AT TIME ZONE 'UTC')::date AS day,
    h.jobid,
    MAX(h.jobname) AS jobname,
    COUNT(*)::int AS samples,
    ROUND(percentile_cont(0.95) WITHIN GROUP (ORDER BY h.last_duration_ms))::int AS p95_ms,
    ROUND(AVG(h.last_duration_ms))::int AS avg_ms,
    MAX(h.last_duration_ms)::int AS max_ms,
    ROUND(
      100.0 * COUNT(*) FILTER (WHERE COALESCE(h.consecutive_failures, 0) > 0) / NULLIF(COUNT(*), 0),
      2
    ) AS failure_rate_pct
  FROM public.cron_health_history h
  WHERE h.captured_at >= (now() - make_interval(days => GREATEST(_days, 1)))
  GROUP BY 1, 2
  ON CONFLICT (jobid, day) DO UPDATE SET
    jobname = EXCLUDED.jobname,
    samples = EXCLUDED.samples,
    p95_ms = EXCLUDED.p95_ms,
    avg_ms = EXCLUDED.avg_ms,
    max_ms = EXCLUDED.max_ms,
    failure_rate_pct = EXCLUDED.failure_rate_pct,
    updated_at = now();

  GET DIAGNOSTICS v_rows = ROW_COUNT;

  -- Guardar tudo: o apagamento por idade foi retirado desta rotina.

  -- Detecção de degradação sustentada: p95 do dia corrente vs. mediana histórica.
  FOR r IN
    SELECT * FROM public.cron_p95_daily
    WHERE day = (now() AT TIME ZONE 'UTC')::date
      AND p95_ms IS NOT NULL
      AND samples >= 3
  LOOP
    SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY p95_ms), COUNT(*)
      INTO v_baseline, v_days
      FROM public.cron_p95_daily
     WHERE jobid = r.jobid
       AND day < r.day
       AND p95_ms IS NOT NULL;

    CONTINUE WHEN v_days IS NULL OR v_days < 3 OR v_baseline IS NULL OR v_baseline <= 0;

    v_drift := ROUND(((r.p95_ms - v_baseline) / v_baseline) * 100, 0);
    CONTINUE WHEN v_drift < 50;

    SELECT EXISTS (
      SELECT 1 FROM public.push_notifications pn
      WHERE pn.created_at > now() - INTERVAL '24 hours'
        AND pn.data->>'type' = 'cron_p95_degradation'
        AND pn.data->>'jobid' = r.jobid::text
    ) INTO v_already;

    CONTINUE WHEN v_already;

    INSERT INTO public.push_notifications (user_id, title, body, status, data)
    SELECT DISTINCT ur.user_id,
           'Rotina automática mais lenta que o normal',
           format('%s está %s%% mais lenta hoje (p95 %sms vs. mediana histórica %sms).',
                  COALESCE(r.jobname, 'job ' || r.jobid::text),
                  v_drift::int, r.p95_ms, ROUND(v_baseline)::int),
           'pending',
           jsonb_build_object(
             'type', 'cron_p95_degradation',
             'jobid', r.jobid,
             'jobname', r.jobname,
             'drift_pct', v_drift,
             'p95_ms', r.p95_ms,
             'baseline_ms', ROUND(v_baseline)::int,
             'route', '/admin/monitoring',
             'severity', 'warning'
           )
    FROM public.user_roles ur
    WHERE ur.role IN ('coordinator', 'manager')
      AND ur.is_active = true;
  END LOOP;

  RETURN v_rows;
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
  -- net._http_response, ligado ao pedido em net.http_request_queue pela id.
  -- A rotina e identificada pelo ultimo segmento da URL (o nome da funcao);
  -- cron.job.command guarda o mesmo endereco, entao o casamento e direto.
  http_falhas AS (
    SELECT app_private.nome_da_funcao_na_url(q.url) AS funcao,
           count(*)::integer AS n,
           max(r.created) AS ultima,
           (array_agg(r.status_code ORDER BY r.created DESC))[1] AS codigo,
           (array_agg(r.error_msg ORDER BY r.created DESC))[1] AS erro
      FROM net._http_response r
      JOIN net.http_request_queue q ON q.id = r.id
     WHERE r.created > now() - INTERVAL '7 days'
       AND (r.status_code IS NULL OR r.status_code >= 400 OR r.timed_out)
     GROUP BY app_private.nome_da_funcao_na_url(q.url)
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
