CREATE OR REPLACE FUNCTION public.escalate_job_priorities()
 RETURNS TABLE(job_id uuid, order_number text, novo_prioridade text, de_prioridade text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  WITH hoje AS (SELECT (now() AT TIME ZONE 'America/Sao_Paulo')::date AS d),
  alvo AS (
    SELECT j.id,
           j.order_number,
           j.priority AS prioridade_antiga,
           CASE
             WHEN j.scheduled_date < (SELECT d FROM hoje) AND j.priority IS DISTINCT FROM 'urgent' THEN 'urgent'
             WHEN j.scheduled_date = (SELECT d FROM hoje) AND j.status = 'queue'
                  AND j.priority IN ('medium', 'low') THEN 'high'
           END AS prioridade_nova
    FROM public.jobs j
    WHERE j.scheduled_date IS NOT NULL
      AND j.status NOT IN ('finished', 'cancelled', 'production')
      AND (j.scheduled_date < (SELECT d FROM hoje) OR j.scheduled_date = (SELECT d FROM hoje))
  ),
  mudar AS (
    SELECT * FROM alvo WHERE prioridade_nova IS NOT NULL
  ),
  gravado AS (
    UPDATE public.jobs j
       SET priority = m.prioridade_nova,
           updated_at = now()
      FROM mudar m
     WHERE j.id = m.id
    RETURNING j.id, j.order_number, j.priority, m.prioridade_antiga
  )
  SELECT g.id, g.order_number, g.priority, g.prioridade_antiga FROM gravado g;
END;
$function$
