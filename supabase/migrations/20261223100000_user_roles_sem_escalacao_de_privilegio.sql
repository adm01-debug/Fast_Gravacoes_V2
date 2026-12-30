-- Fecha a escalacao de privilegio em public.user_roles.
--
-- Causa: "Managers can manage non-privileged roles" e "Staff can update
-- non-privileged roles" barravam so admin/manager no papel gravado, entao um
-- manager (ou um coordinator, pela segunda) podia conceder 'coordinator' a
-- quem quisesse — inclusive a si mesmo — e subir de nivel sozinho.
--
-- Correcao: as policies de gestao passam a conceder apenas 'operator' e uma
-- policy RESTRICTIVE impede qualquer um de mexer no proprio vinculo.
--
-- ATENCAO ANTES DE APLICAR: a RESTRICTIVE vale tambem para o admin (quatro
-- olhos, proposital). Confirme que existe mais de um admin ativo em
-- user_roles, senao o unico admin perde a capacidade de corrigir o proprio
-- papel. Idempotente: DROP IF EXISTS + CREATE. Forward-only.

-- Gestao de papel por manager: so concede/remove 'operator'.
DROP POLICY IF EXISTS "Managers can manage non-privileged roles" ON public.user_roles;
CREATE POLICY "Managers can manage non-privileged roles"
  ON public.user_roles
  FOR ALL
  TO authenticated
    USING ((app_private.has_role((SELECT auth.uid()), 'manager'::app_role) AND (role = 'operator'::app_role)))
    WITH CHECK ((app_private.has_role((SELECT auth.uid()), 'manager'::app_role) AND (role = 'operator'::app_role)));

-- Update por staff: admin segue amplo; coordinator/manager so em 'operator'.
DROP POLICY IF EXISTS "Staff can update non-privileged roles" ON public.user_roles;
CREATE POLICY "Staff can update non-privileged roles"
  ON public.user_roles
  FOR UPDATE
  TO authenticated
    USING ((app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) AND (role = 'operator'::app_role))))
    WITH CHECK ((app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) AND (role = 'operator'::app_role))));

-- Quatro olhos: ninguem cria, altera ou apaga o proprio vinculo de papel.
-- Por comando (nunca FOR ALL) para nao derrubar "Users can view their own
-- roles" — SELECT do proprio papel continua liberado.
DROP POLICY IF EXISTS "Quatro olhos no proprio vinculo de papel (insert)" ON public.user_roles;
CREATE POLICY "Quatro olhos no proprio vinculo de papel (insert)"
  ON public.user_roles
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
    WITH CHECK (user_id <> (SELECT auth.uid()));

DROP POLICY IF EXISTS "Quatro olhos no proprio vinculo de papel (update)" ON public.user_roles;
CREATE POLICY "Quatro olhos no proprio vinculo de papel (update)"
  ON public.user_roles
  AS RESTRICTIVE
  FOR UPDATE
  TO authenticated
    USING (user_id <> (SELECT auth.uid()))
    WITH CHECK (user_id <> (SELECT auth.uid()));

DROP POLICY IF EXISTS "Quatro olhos no proprio vinculo de papel (delete)" ON public.user_roles;
CREATE POLICY "Quatro olhos no proprio vinculo de papel (delete)"
  ON public.user_roles
  AS RESTRICTIVE
  FOR DELETE
  TO authenticated
    USING (user_id <> (SELECT auth.uid()));
