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
$function$
