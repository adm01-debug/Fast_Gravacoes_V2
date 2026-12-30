-- Etapa 157 — BD-08: separa por operação a policy ampla de maintenance_item_responses.
--
-- Antes: "Active roles can manage item responses" (ALL, has_any_active_role()) dava a
-- qualquer papel ativo o direito de reescrever a evidência do checklist de manutenção.
-- Medido no snapshot (origin/contexto):
--   SELECT -> "Authenticated users can view item responses" [mantida] + policy de SELECT true
--   INSERT -> NÃO existe INSERT direto no aplicativo: quem grava é a RPC
--             public.complete_maintenance_record(jsonb) (SECURITY INVOKER,
--             GRANT EXECUTE ... TO authenticated, service_role), chamada em
--             useTPMLifecycleMutations.ts:228. A RPC insere com record_id cujo registro
--             pertence a quem executou (performed_by = auth.uid()) — então o INSERT fica
--             amarrado ao dono do registro de manutenção.
--   UPDATE -> nenhum caminho no aplicativo
--   DELETE -> nenhum caminho no aplicativo; apagar evidência é ação de supervisão
--
-- Não há coluna de autoria nas respostas (herda o dono via record_id -> maintenance_records.performed_by).

BEGIN;

CREATE POLICY "Executors can insert their item responses"
  ON public.maintenance_item_responses
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.maintenance_records mr
      WHERE mr.id = maintenance_item_responses.record_id
        AND mr.performed_by = auth.uid()
    )
  );

CREATE POLICY "Elevated roles can update item responses"
  ON public.maintenance_item_responses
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

CREATE POLICY "Elevated roles can delete item responses"
  ON public.maintenance_item_responses
  FOR DELETE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Active roles can manage item responses" ON public.maintenance_item_responses;

COMMIT;