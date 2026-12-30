CREATE OR REPLACE FUNCTION public.approve_maintenance_record(p_record_id uuid, p_approver_id uuid DEFAULT NULL::uuid, p_next_due timestamp with time zone DEFAULT NULL::timestamp with time zone, p_schedule_id uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_approver uuid := auth.uid();
  v_performed_by uuid;
  v_elevado boolean;
BEGIN
  IF v_approver IS NULL THEN
    RAISE EXCEPTION 'Aprovacao exige sessao autenticada';
  END IF;

  -- (2) papel elevado ativo
  v_elevado := app_private.has_role(v_approver, 'coordinator'::public.app_role)
            OR app_private.has_role(v_approver, 'manager'::public.app_role)
            OR app_private.has_role(v_approver, 'admin'::public.app_role);

  IF NOT v_elevado THEN
    RAISE EXCEPTION 'Aprovacao de manutencao exige papel de coordenador, gerente ou administrador';
  END IF;

  SELECT performed_by INTO v_performed_by
    FROM public.maintenance_records
   WHERE id = p_record_id;

  -- (1) quem executou nao aprova a propria manutencao
  IF v_performed_by IS NOT NULL AND v_performed_by = v_approver THEN
    RAISE EXCEPTION 'Quem executou a manutencao nao pode aprova-la; peca a aprovacao a outra pessoa';
  END IF;

  -- Guarda atomica: so aprova quem ainda espera decisao.
  UPDATE public.maintenance_records
     SET status = 'approved',
         approver_id = v_approver,
         approved_at = now(),
         next_scheduled_date_after_approval = p_next_due
   WHERE id = p_record_id
     AND status = 'completed';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registro ja foi processado por outra aprovacao/correcao';
  END IF;

  IF p_schedule_id IS NOT NULL THEN
    UPDATE public.maintenance_schedules
       SET last_completed_at = now(),
           next_due_at = p_next_due
     WHERE id = p_schedule_id;

    UPDATE public.maintenance_alerts
       SET is_resolved = true,
           resolved_at = now()
     WHERE schedule_id = p_schedule_id
       AND is_resolved = false;
  END IF;
END;
$function$
