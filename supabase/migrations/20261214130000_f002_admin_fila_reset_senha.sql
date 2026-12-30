-- F-002: admin puro não enxergava nem aprovava a fila de troca de senha.
--
-- approve-password-reset/index.ts:44 já aceitava admin, mas as policies de
-- SELECT/UPDATE de password_reset_requests citavam apenas coordinator e
-- manager: a consulta da tela voltava vazia (RLS filtra a linha, não devolve
-- erro) e o botão de aprovar devolvia 403 para quem tem só o papel admin.
--
-- Mantém o recorte: staff comum continua sem ver a fila.
-- Idempotente: DROP IF EXISTS + CREATE.

DROP POLICY IF EXISTS "Coordinators and managers can view all requests"
  ON public.password_reset_requests;
CREATE POLICY "Coordinators and managers can view all requests"
  ON public.password_reset_requests
  AS PERMISSIVE FOR SELECT TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "Coordinators and managers can update requests"
  ON public.password_reset_requests;
CREATE POLICY "Coordinators and managers can update requests"
  ON public.password_reset_requests
  AS PERMISSIVE FOR UPDATE TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  )
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );
