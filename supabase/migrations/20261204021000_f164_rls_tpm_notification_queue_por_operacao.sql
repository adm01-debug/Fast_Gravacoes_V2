-- Etapa 164 — BD-08: separa por operação a policy ampla de tpm_notification_queue.
--
-- Antes: "Active roles can access tpm notification queue" (ALL) dava a qualquer papel
-- ativo o poder de injetar notificação na fila (INSERT), alterar e apagar.
-- Uso no aplicativo (src/features/maintenance/components/TPMNotificationQueue.tsx):
--   SELECT (:24) fila das últimas 50
--   UPDATE (:40) "tentar de novo": status='pending', retry_count=0, next_retry_at=now()
-- Quem ENFILEIRA é o banco (funções/triggers de TPM em background, SECURITY DEFINER /
-- service_role), nunca a tela. DELETE: nenhum caminho no aplicativo.
-- Regra: reenfileirar (UPDATE) é ação de supervisão; inserir e apagar fica com o
-- backend (service_role, que não passa por RLS).

BEGIN;

CREATE POLICY "Elevated roles can retry tpm notifications"
  ON public.tpm_notification_queue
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

DROP POLICY IF EXISTS "Active roles can access tpm notification queue" ON public.tpm_notification_queue;

COMMIT;