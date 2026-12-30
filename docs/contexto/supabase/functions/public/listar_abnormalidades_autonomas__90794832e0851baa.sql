CREATE OR REPLACE FUNCTION public.listar_abnormalidades_autonomas(p_dias integer DEFAULT 7)
 RETURNS TABLE(check_id uuid, machine_id uuid, machine_name text, operator_id uuid, completed_at timestamp with time zone, notes text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT c.id, c.machine_id, m.name, c.operator_id, c.completed_at, c.notes
    FROM public.autonomous_maintenance_checks c
    JOIN public.machines m ON m.id = c.machine_id
   WHERE c.abnormality_found
     AND c.completed_at >= now() - make_interval(days => GREATEST(p_dias, 1))
   ORDER BY c.completed_at DESC;
$function$
