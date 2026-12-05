-- F-016 (dossie docs/pendencias): editar o perfil de outro usuario falhava.
--
-- A tela de Usuarios (UserManagement.tsx:109) permite que coordinator/manager
-- corrijam nome, telefone e foto de um colega, mas a unica policy de UPDATE em
-- profiles era `auth.uid() = id`. O UPDATE afetava zero linhas sem erro, entao
-- o dossie F-016 aparecia como "resolvida" sem funcionar (o front detectava a
-- recusa e o gestor ficava sem poder editar ninguem).
--
-- Correcao: quem gerencia usuarios passa a poder editar o perfil dos demais.
-- A guarda de escalada impede que um coordinator/manager altere o perfil de um
-- admin -- ele nao gerencia admin (mesma regra de "Staff can update
-- non-privileged roles" em user_roles).

DROP POLICY IF EXISTS "Staff can update other profiles" ON public.profiles;

CREATE POLICY "Staff can update other profiles"
  ON public.profiles
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
  USING (
    (SELECT auth.uid()) <> id
    AND (
      app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
      OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    )
    AND NOT EXISTS (
      SELECT 1
        FROM public.user_roles ur
       WHERE ur.user_id = profiles.id
         AND ur.role = 'admin'::app_role
    )
  )
  WITH CHECK (
    (SELECT auth.uid()) <> id
    AND (
      app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
      OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    )
    AND NOT EXISTS (
      SELECT 1
        FROM public.user_roles ur
       WHERE ur.user_id = profiles.id
         AND ur.role = 'admin'::app_role
    )
  );

COMMENT ON POLICY "Staff can update other profiles" ON public.profiles IS
  'F-016: coordinator/manager corrigem o perfil de um colega (nome, telefone, foto), nunca de um admin.';
