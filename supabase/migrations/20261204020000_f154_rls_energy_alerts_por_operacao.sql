-- Etapa 154 — BD-08: separa por operação a policy ampla de energy_alerts.
--
-- Antes: a policy "Active roles can manage energy alerts" (ALL, usando
-- has_any_active_role()) se somava às policies finas e anulava qualquer regra
-- mais estreita. Medido no snapshot (origin/contexto, policies.md):
--   SELECT  -> "Authenticated users can view energy alerts" (has_any_active_role)
--              + "Energy readers can view energy alerts" (has_permission 'energy:read')  [mantidas]
--   INSERT  -> "Active roles can create energy alerts"  (coordinator/manager/operator/admin) [mantida]
--   UPDATE  -> "Active roles can update energy alerts"  (coordinator/manager/operator/admin) [mantida]
--   DELETE  -> "Active roles can delete energy alerts" (coordinator/manager/operator/admin)
--              + a ampla. Medido no Postgres 16 com o snapshot completo: com só a ampla
--              removida o operador continuava apagando (`DELETE 1`) por causa da fina.
--              Por isso a fina de DELETE também sai e apagar passa a ser supervisão.
--
-- Uso no aplicativo (src/features/analytics/hooks/useEnergy.ts:120 e :275): só
-- SELECT (alertas não resolvidos) e UPDATE (resolver alerta; o hook não envia
-- resolved_by, então a policy de UPDATE continua por papel). Nenhum INSERT nem
-- DELETE saem do aplicativo. Não há coluna de autoria na tabela (snapshot:
-- id, machine_id, alert_type, threshold_value, current_value, severity, message,
-- is_resolved, resolved_at, resolved_by, created_at) — por isso a escrita fica
-- em papel, não em "autor do registro".
--
-- A tabela permite DELETE, mas apagar alerta de energia é ação de supervisão:
-- fica com coordinator/manager/admin (mesma forma de "Staff manage all packaging
-- tasks"). Operator continua podendo resolver (UPDATE), não apagar.

BEGIN;

CREATE POLICY "Elevated roles can delete energy alerts"
  ON public.energy_alerts
  FOR DELETE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

-- Só remove depois das novas estarem no lugar (a leitura nunca fica descoberta).
DROP POLICY IF EXISTS "Active roles can delete energy alerts" ON public.energy_alerts;
DROP POLICY IF EXISTS "Active roles can manage energy alerts" ON public.energy_alerts;

COMMIT;