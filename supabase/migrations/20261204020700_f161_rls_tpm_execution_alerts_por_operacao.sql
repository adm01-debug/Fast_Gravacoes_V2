-- Etapa 161 — BD-08: separa por operação a policy ampla de tpm_execution_alerts.
--
-- Antes: "Active roles can manage tpm execution alerts" (ALL) dava escrita e exclusão
-- de alerta de TPM a qualquer papel ativo.
-- Uso no aplicativo: só SELECT (src/features/maintenance/hooks/useTPMData.ts:143).
-- Quem grava é a RPC public.complete_maintenance_record(jsonb) — SECURITY INVOKER,
-- executada pelo próprio operador (useTPMLifecycleMutations.ts:228), que insere alertas
-- no registro em que ele é performed_by (ver 20261001143200:68-77).
-- UPDATE (marcar resolved) e DELETE: nenhum caminho no aplicativo -> supervisão.
-- execution_id aponta para maintenance_records (FK NOT VALID, snapshot), é a coluna
-- que amarra o alerta ao dono da execução.

BEGIN;

CREATE POLICY "Executors can insert their execution alerts"
  ON public.tpm_execution_alerts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.maintenance_records mr
      WHERE mr.id = tpm_execution_alerts.execution_id
        AND mr.performed_by = auth.uid()
    )
  );

CREATE POLICY "Elevated roles can update execution alerts"
  ON public.tpm_execution_alerts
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

CREATE POLICY "Elevated roles can delete execution alerts"
  ON public.tpm_execution_alerts
  FOR DELETE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Active roles can manage tpm execution alerts" ON public.tpm_execution_alerts;

COMMIT;