CREATE OR REPLACE FUNCTION public.purge_cron_run_details()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'cron'
AS $function$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM cron.job_run_details
   WHERE end_time < now() - interval '30 days'
     AND status IN ('succeeded', 'failed');
  GET DIAGNOSTICS v_deleted = row_count;
  RETURN v_deleted;
END;
$function$
