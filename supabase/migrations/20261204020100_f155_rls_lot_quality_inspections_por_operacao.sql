-- Etapa 155 — BD-08: separa por operação a policy ampla de lot_quality_inspections.
--
-- Antes: "Active roles can manage inspections" (ALL, has_any_active_role()) somava-se
-- às finas e deixava qualquer papel ativo apagar a prova de inspeção de qualidade.
-- Medido no snapshot (origin/contexto):
--   SELECT -> "Authenticated users can view quality inspections" (has_any_active_role) [mantida]
--   INSERT -> só a ampla permitia; a inspeção é um registro de medição, não de pessoa
--   UPDATE -> não usado pelo aplicativo (não há mutation de update; createInspection só
--             faz INSERT, useTraceability.ts:285) -> fica com coordinator/manager/admin
--   DELETE -> idem -> coordinator/manager/admin
--
-- Coluna de autoria: inspector_id (nullable, FK ausente, snapshot). O aplicativo NÃO
-- preenche inspector_id em createInspection (useTraceability.ts:270-284) e o único
-- caminho de escrita do banco é o INSERT direto do hook. Por isso o INSERT não pode
-- ser preso a "próprio autor" hoje: seria bloqueio silencioso da tela de inspeção.
-- Regra adotada: qualquer papel ativo registra inspeção (como antes) e, se informar
-- inspector_id, ele tem de ser o próprio usuário; alterar e apagar é supervisão.

BEGIN;

CREATE POLICY "Active roles can register quality inspections"
  ON public.lot_quality_inspections
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_active_role()
    AND (inspector_id IS NULL OR inspector_id = auth.uid())
  );

CREATE POLICY "Elevated roles can update quality inspections"
  ON public.lot_quality_inspections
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

CREATE POLICY "Elevated roles can delete quality inspections"
  ON public.lot_quality_inspections
  FOR DELETE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

-- "Coordinators can manage quality inspections" (ALL para coordinator) já cobre o
-- que o papel elevado precisa; sai junto com a ampla para não duplicar caminho.
DROP POLICY IF EXISTS "Active roles can manage inspections" ON public.lot_quality_inspections;
DROP POLICY IF EXISTS "Coordinators can manage quality inspections" ON public.lot_quality_inspections;

COMMIT;