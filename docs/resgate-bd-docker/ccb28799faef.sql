-- Resgatado de volume Docker orfao (esquema ccb28799faef); NAO e migration.
-- Itens: FUNCTION:get_finished_jobs_for_productivity
-- Bancos de origem (exemplos): 88cef5f2d08c/postgres (+0)

CREATE FUNCTION public.get_finished_jobs_for_productivity(p_start timestamp with time zone) RETURNS TABLE(id uuid, machine_id uuid, operator_id uuid, quantity integer, produced_quantity integer, lost_pieces integer, estimated_duration integer, actual_start_time timestamp with time zone, actual_end_time timestamp with time zone)
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NOT (app_private.has_role(auth.uid(), 'coordinator'::public.app_role)
              OR app_private.has_role(auth.uid(), 'manager'::public.app_role)
              OR app_private.has_role(auth.uid(), 'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'Apenas coordenadores, gerentes e administradores veem a produtividade.'
      USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT j.id, j.machine_id, j.operator_id, j.quantity, j.produced_quantity,
         j.lost_pieces, j.estimated_duration, j.actual_start_time, j.actual_end_time
  FROM public.jobs j
  WHERE j.status = 'finished'
    AND j.actual_end_time >= p_start
  UNION ALL
  SELECT a.id, a.machine_id, a.operator_id, a.quantity, a.produced_quantity,
         a.lost_pieces, a.estimated_duration, a.actual_start_time, a.actual_end_time
  FROM public.archived_jobs a
  WHERE a.status = 'finished'
    AND a.actual_end_time >= p_start;
END;
$$;
