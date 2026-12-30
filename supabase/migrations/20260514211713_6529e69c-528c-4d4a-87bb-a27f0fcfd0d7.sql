-- 1. Reforço de RLS na error_logs
DROP POLICY IF EXISTS "Authenticated users can insert error logs" ON public.error_logs;
CREATE POLICY "Users can insert error logs" 
ON public.error_logs 
FOR INSERT 
WITH CHECK (auth.uid() IS NOT NULL);

-- 2. Restrição de funções SECURITY DEFINER
-- Guarda de existencia (to_regprocedure): parte dessas funcoes foi criada a mao no
-- ambiente legado e nao pertence a cadeia versionada. Sem a guarda, este arquivo
-- falhava em banco limpo (staging, DR, dev local) no primeiro nome ausente e
-- derrubava toda a cadeia de migrations.
DO $$
DECLARE
  function_signature text;
  signatures text[] := ARRAY[
    'public.audit_logistics_changes()',
    'public.audit_technical_sheet_changes()',
    'public.audit_tpm_execution_changes()',
    'public.check_job_overlap()',
    'public.create_technical_sheet_version()',
    'public.handle_new_user()',
    'public.log_role_changes()',
    'public.log_security_violation()',
    'public.log_technical_sheet_change()',
    'public.notify_loss_risk()',
    'public.notify_tpm_email()',
    'public.trigger_auto_promotion()',
    'public.update_inventory_stock()',
    'public.validate_inventory_stock()',
    'public.verify_audit_chain()',
    'public.verify_audit_chain(integer)'
  ];
BEGIN
  FOREACH function_signature IN ARRAY signatures LOOP
    IF to_regprocedure(function_signature) IS NOT NULL THEN
      EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', function_signature);
      EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', function_signature);
    END IF;
  END LOOP;
END $$;

-- 3. Constraints de integridade
DO $$ 
BEGIN
    -- Validar horários dos Jobs
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'check_job_times') THEN
        ALTER TABLE public.jobs ADD CONSTRAINT check_job_times CHECK (end_time >= start_time);
    END IF;

    -- Validar estoque positivo em inventory_items (current_stock)
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'check_positive_stock') THEN
        ALTER TABLE public.inventory_items ADD CONSTRAINT check_positive_stock CHECK (current_stock >= 0);
    END IF;
END $$;

-- 4. Otimização de Performance e Auditoria
CREATE INDEX IF NOT EXISTS idx_audit_log_created_at_desc ON public.audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_error_logs_created_at_desc ON public.error_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_status_scheduled ON public.jobs(status, scheduled_date);
CREATE INDEX IF NOT EXISTS idx_security_events_type_user ON public.security_events(event_type, user_id);
CREATE INDEX IF NOT EXISTS idx_qr_scan_history_scanned_at_desc ON public.qr_scan_history(scanned_at DESC);
