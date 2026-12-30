-- Etapa 162 — BD-08: separa por operação a policy ampla de tpm_execution_parts.
--
-- Antes: "Active roles can manage tpm parts" (ALL) dava escrita e exclusão de peças
-- usadas na manutenção a qualquer papel ativo.
-- Uso no aplicativo: só SELECT (useTPMData.ts:129). Quem grava é a RPC
-- complete_maintenance_record (SECURITY INVOKER do executor; 20261001143200:110-118),
-- amarrada a execution_id -> maintenance_records.performed_by.
-- UPDATE e DELETE: nenhum caminho no aplicativo -> supervisão.

BEGIN;

CREATE POLICY "Executors can insert their execution parts"
  ON public.tpm_execution_parts
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.maintenance_records mr
      WHERE mr.id = tpm_execution_parts.execution_id
        AND mr.performed_by = auth.uid()
    )
  );

CREATE POLICY "Elevated roles can update execution parts"
  ON public.tpm_execution_parts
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

CREATE POLICY "Elevated roles can delete execution parts"
  ON public.tpm_execution_parts
  FOR DELETE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Active roles can manage tpm parts" ON public.tpm_execution_parts;

COMMIT;