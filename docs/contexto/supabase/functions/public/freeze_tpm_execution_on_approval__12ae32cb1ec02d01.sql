CREATE OR REPLACE FUNCTION public.freeze_tpm_execution_on_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF NEW.status = 'approved'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'approved') THEN
    BEGIN
      INSERT INTO public.tpm_executions (
        id, schedule_id, machine_id, technician_id, started_at, finished_at,
        duration_minutes, status, notes, signature_url, checklist_version,
        checklist_snapshot, technical_sheet_id, adjustment_parameters,
        technical_sheet_version, quality_checklist_results, failure_risk_detected,
        created_at, updated_at
      )
      SELECT
        NEW.id, NEW.schedule_id, NEW.machine_id,
        (SELECT u.id FROM auth.users u WHERE u.id = NEW.performed_by),
        NEW.started_at, COALESCE(NEW.completed_at, now()),
        GREATEST(0, round(EXTRACT(EPOCH FROM (COALESCE(NEW.completed_at, now()) - NEW.started_at)) / 60))::int,
        'approved', NEW.notes, NEW.signature_url, NEW.checklist_version,
        NEW.checklist_snapshot, NEW.technical_sheet_id,
        COALESCE(NEW.adjustment_parameters, '{}'::jsonb),
        NEW.technical_sheet_version,
        COALESCE(NEW.quality_responses, '[]'::jsonb), false,
        COALESCE(NEW.approved_at, now()), COALESCE(NEW.approved_at, now())
      ON CONFLICT (id) DO NOTHING;
    EXCEPTION WHEN others THEN
      RAISE WARNING 'freeze_tpm_execution_on_approval falhou para %: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$function$
