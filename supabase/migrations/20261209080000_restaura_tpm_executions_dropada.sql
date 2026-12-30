-- Restaura `public.tpm_executions`.
--
-- As migrations antigas `20261207260000_a499_aposenta_tpm_executions` (DROP TABLE) e
-- `20261207150000_g16` / `20261207140000_g15` (DROP de funcoes de TPM) JA foram
-- aplicadas em producao antes de a regra do dono ("orfa recebe uso, nao e
-- descartada") valer. A tabela estava vazia (a a499 abortava se houvesse linha),
-- entao nenhum dado se perdeu. Esta migration a recria exatamente como estava
-- (colunas, FKs, indices, RLS, gatilho de updated_at); as funcoes sao recriadas
-- pelas migrations de regra de negocio (g16 de TPM e aviso de aprovadores).
--
-- Idempotente: pode rodar mesmo se a tabela ja existir. Sem anon: o acesso real
-- e so de usuario logado (RLS) e service_role.

CREATE TABLE IF NOT EXISTS public.tpm_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  schedule_id uuid REFERENCES public.maintenance_schedules(id) ON DELETE CASCADE,
  machine_id uuid REFERENCES public.machines(id) ON DELETE CASCADE,
  technician_id uuid REFERENCES auth.users(id),
  started_at timestamptz DEFAULT now(),
  finished_at timestamptz,
  duration_minutes integer,
  status text DEFAULT 'in_progress',
  notes text,
  signature_url text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  checklist_version integer,
  checklist_snapshot jsonb,
  technical_sheet_id uuid REFERENCES public.technical_sheets(id),
  adjustment_parameters jsonb DEFAULT '{}'::jsonb,
  technical_sheet_version integer,
  quality_checklist_results jsonb DEFAULT '[]'::jsonb,
  failure_risk_detected boolean DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_tpm_executions_machine_id ON public.tpm_executions (machine_id);
CREATE INDEX IF NOT EXISTS idx_tpm_executions_schedule_id ON public.tpm_executions (schedule_id);
CREATE INDEX IF NOT EXISTS idx_tpm_executions_technical_sheet_id ON public.tpm_executions (technical_sheet_id);
CREATE INDEX IF NOT EXISTS idx_tpm_executions_technician_id ON public.tpm_executions (technician_id);

ALTER TABLE public.tpm_executions ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.tpm_executions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tpm_executions TO authenticated;
GRANT ALL ON TABLE public.tpm_executions TO service_role;

DROP POLICY IF EXISTS "Active roles can view tpm executions" ON public.tpm_executions;
CREATE POLICY "Active roles can view tpm executions" ON public.tpm_executions
  FOR SELECT TO authenticated
  USING (public.has_any_active_role());

DROP POLICY IF EXISTS "Technicians can insert own tpm executions" ON public.tpm_executions;
CREATE POLICY "Technicians can insert own tpm executions" ON public.tpm_executions
  FOR INSERT TO authenticated
  WITH CHECK (
    technician_id = (SELECT auth.uid())
    OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Technician or elevated can update tpm executions" ON public.tpm_executions;
CREATE POLICY "Technician or elevated can update tpm executions" ON public.tpm_executions
  FOR UPDATE TO authenticated
  USING (
    technician_id = (SELECT auth.uid())
    OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  )
  WITH CHECK (
    technician_id = (SELECT auth.uid())
    OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Elevated can delete tpm executions" ON public.tpm_executions;
CREATE POLICY "Elevated can delete tpm executions" ON public.tpm_executions
  FOR DELETE TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

-- updated_at: reaproveita a funcao que ja existe (handle_tpm_updated_at).
DO $$
BEGIN
  IF to_regprocedure('public.handle_tpm_updated_at()') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS set_tpm_executions_updated_at ON public.tpm_executions;
    CREATE TRIGGER set_tpm_executions_updated_at
      BEFORE UPDATE ON public.tpm_executions
      FOR EACH ROW EXECUTE FUNCTION public.handle_tpm_updated_at();
  END IF;
END $$;

COMMENT ON TABLE public.tpm_executions IS
  'Execucao de TPM por agenda (subconjunto das colunas de maintenance_records). Mantida de proposito: recebe a copia congelada da execucao aprovada.';
