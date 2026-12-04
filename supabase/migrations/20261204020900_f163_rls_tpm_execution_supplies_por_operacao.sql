-- Etapa 163 — BD-08: separa por operação a policy ampla de tpm_execution_supplies.
--
-- Antes: "Active roles can manage execution supplies" (ALL) dava escrita e exclusão de
-- insumos registrados na manutenção a qualquer papel ativo.
-- Uso no aplicativo: só SELECT (useTPMData.ts:136). Quem grava é a RPC
-- complete_maintenance_record (20261001143200:79-88), amarrada a
-- execution_id -> maintenance_records.performed_by. A fina de INSERT que já existia
-- ("Active roles can insert execution supplies", has_any_active_role) é substituída
-- pela regra do dono.

BEGIN;

CREATE POLICY "Executors can insert their execution supplies"
  ON public.tpm_execution_supplies
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.maintenance_records mr
      WHERE mr.id = tpm_execution_supplies.execution_id
        AND mr.performed_by = auth.uid()
    )
  );

CREATE POLICY "Elevated roles can update execution supplies"
  ON public.tpm_execution_supplies
  FOR UPDATE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  )
  WITH CHECK (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Elevated roles can delete execution supplies"
  ON public.tpm_execution_supplies
  FOR DELETE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Active roles can insert execution supplies" ON public.tpm_execution_supplies;
DROP POLICY IF EXISTS "Active roles can manage execution supplies" ON public.tpm_execution_supplies;

COMMIT;