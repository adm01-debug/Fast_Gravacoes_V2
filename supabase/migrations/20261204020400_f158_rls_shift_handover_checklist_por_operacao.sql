-- Etapa 158 — BD-08: separa por operação a policy ampla de shift_handover_checklist.
--
-- Antes: "Active roles can manage handover checklist" (ALL) deixava qualquer papel ativo
-- escrever e apagar o checklist da passagem de turno, anulando as regras finas.
-- Uso no aplicativo (src/hooks/shift-handover/useShiftHandoverMutations.ts):
--   INSERT (:20)  itens do checklist criados junto com a passagem (handover_id novo)
--   UPDATE (:74)  marcar/desmarcar item (is_checked, checked_at), pelo participante
--   SELECT (:60)  leitura da passagem
--   DELETE        nenhum caminho no aplicativo
-- Regra: a escrita fica com quem participa da passagem (saída/entrada) ou supervisão —
-- mesma regra que shift_occurrences e shift_pending_tasks já usam, via shift_handovers.

BEGIN;

CREATE POLICY "Handover participants can insert checklist items"
  ON public.shift_handover_checklist
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shift_handovers h
      WHERE h.id = shift_handover_checklist.handover_id
        AND (h.outgoing_operator_id = auth.uid() OR h.incoming_operator_id = auth.uid())
    )
    OR app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Handover participants can update checklist items"
  ON public.shift_handover_checklist
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.shift_handovers h
      WHERE h.id = shift_handover_checklist.handover_id
        AND (h.outgoing_operator_id = auth.uid() OR h.incoming_operator_id = auth.uid())
    )
    OR app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.shift_handovers h
      WHERE h.id = shift_handover_checklist.handover_id
        AND (h.outgoing_operator_id = auth.uid() OR h.incoming_operator_id = auth.uid())
    )
    OR app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

CREATE POLICY "Elevated roles can delete checklist items"
  ON public.shift_handover_checklist
  FOR DELETE
  TO authenticated
  USING (
    app_private.has_role(auth.uid(), 'coordinator'::app_role)
    OR app_private.has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Active roles can manage handover checklist" ON public.shift_handover_checklist;
DROP POLICY IF EXISTS "Coordinators can manage shift handover checklist" ON public.shift_handover_checklist;

COMMIT;