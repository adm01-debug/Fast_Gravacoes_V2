-- `public.tpm_executions` tinha as mesmas colunas de `maintenance_records` e
-- nenhum escritor. Regra de negócio dada a ela:
--
--   Quando uma execução de TPM é APROVADA, uma cópia fica congelada em
--   `tpm_executions` (mesmo id). Depois da aprovação o registro vivo ainda pode
--   mudar (observação, correção); o congelado não muda — é o que o auditor vê.
--
-- A cópia nunca derruba a aprovação: se algo falhar (FK, valor inesperado) o
-- gatilho só emite WARNING. `ON CONFLICT DO NOTHING` torna tudo idempotente,
-- inclusive a reaprovação. Execuções já aprovadas entram na carga inicial.
--
-- Depende da tabela existir (a `a499_aposenta_tpm_executions` não a apaga mais).

CREATE OR REPLACE FUNCTION public.freeze_tpm_execution_on_approval()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status = 'approved'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'approved') THEN
    BEGIN
      INSERT INTO public.tpm_executions (
        id, schedule_id, machine_id, technician_id, started_at, finished_at,
        duration_minutes, status, notes, signature_url, checklist_version,
        checklist_snapshot, technical_sheet_id, adjustment_parameters,
        technical_sheet_version, quality_checklist_results, failure_risk_detected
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
        COALESCE(NEW.quality_responses, '[]'::jsonb), false
      ON CONFLICT (id) DO NOTHING;
    EXCEPTION WHEN others THEN
      RAISE WARNING 'freeze_tpm_execution_on_approval falhou para %: %', NEW.id, SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.freeze_tpm_execution_on_approval() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_freeze_tpm_execution_on_approval ON public.maintenance_records;
CREATE TRIGGER trg_freeze_tpm_execution_on_approval
  AFTER INSERT OR UPDATE OF status ON public.maintenance_records
  FOR EACH ROW
  EXECUTE FUNCTION public.freeze_tpm_execution_on_approval();

-- Carga inicial: execuções já aprovadas.
INSERT INTO public.tpm_executions (
  id, schedule_id, machine_id, technician_id, started_at, finished_at,
  duration_minutes, status, notes, signature_url, checklist_version,
  checklist_snapshot, technical_sheet_id, adjustment_parameters,
  technical_sheet_version, quality_checklist_results, failure_risk_detected
)
SELECT
  m.id, m.schedule_id, m.machine_id,
  (SELECT u.id FROM auth.users u WHERE u.id = m.performed_by),
  m.started_at, COALESCE(m.completed_at, m.approved_at, m.started_at),
  GREATEST(0, round(EXTRACT(EPOCH FROM (COALESCE(m.completed_at, m.approved_at, m.started_at) - m.started_at)) / 60))::int,
  'approved', m.notes, m.signature_url, m.checklist_version,
  m.checklist_snapshot, m.technical_sheet_id,
  COALESCE(m.adjustment_parameters, '{}'::jsonb),
  m.technical_sheet_version,
  COALESCE(m.quality_responses, '[]'::jsonb), false
FROM public.maintenance_records m
WHERE m.status = 'approved'
ON CONFLICT (id) DO NOTHING;

COMMENT ON TABLE public.tpm_executions IS
  'Cópia congelada da execução de TPM no momento da aprovação (mesmo id de maintenance_records). Escrita só pelo gatilho trg_freeze_tpm_execution_on_approval.';
