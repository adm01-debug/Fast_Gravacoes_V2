-- Etapa 156 — BD-08: separa por operação a policy ampla de machine_downtime.
--
-- Antes: "Active roles can manage machine downtime" (ALL, has_any_active_role())
-- deixava qualquer papel ativo apagar paradas — que alimentam o indicador de eficiência.
-- Medido no snapshot (origin/contexto):
--   SELECT -> "Authenticated users can view machine downtime" (has_any_active_role) [mantida]
--   INSERT -> lançar parada é trabalho do operador no chão de fábrica [mantido aberto a papel ativo]
--   UPDATE -> encerrar parada (end_time) no aplicativo (useMachineDowntime.ts:60)
--   DELETE -> não usado pelo aplicativo -> coordinator/manager/admin
--
-- Coluna de autoria: operator_id. O aplicativo envia operator_id no INSERT
-- (useMachineDowntime.ts:38), mas nem toda tela pode preenchê-lo; por isso o INSERT
-- aceita operator_id nulo e, quando informado, exige que seja o próprio usuário.
-- UPDATE aceita: autor da parada, ou coordinator/manager/admin. DELETE: só supervisão.

BEGIN;

CREATE POLICY "Active roles can register machine downtime"
  ON public.machine_downtime
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_active_role()
    AND (operator_id IS NULL OR operator_id = auth.uid())
  );

CREATE POLICY "Owner or elevated can update machine downtime"
  ON public.machine_downtime
  FOR UPDATE
  TO authenticated
  USING (
    operator_id = auth.uid()
    OR app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  )
  WITH CHECK (
    operator_id = auth.uid()
    OR app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Elevated roles can delete machine downtime"
  ON public.machine_downtime
  FOR DELETE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Active roles can manage machine downtime" ON public.machine_downtime;

COMMIT;