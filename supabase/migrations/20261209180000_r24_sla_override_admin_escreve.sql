-- R2.4 (regra do dono) -- override de SLA da embalagem so permite coordinator,
-- manager ou admin.
--
-- Causa: as tres policies de escrita de packaging_sla_overrides
-- (insert_coord, update_coord, delete_coord) enumeravam so coordinator e
-- manager. app_private.has_role compara o papel exato (e is_active = true),
-- sem hierarquia, entao o admin ficou de fora: a tela mostrava os botoes e o
-- banco recusava. packaging_settings e packaging_defects ja incluem admin.
--
-- Mesmos nomes de policy: DROP IF EXISTS + CREATE nao acumula policy
-- permissiva sobreposta. operator e viewer continuam de fora. SELECT nao muda.
-- Forward-only; sem tabela nova (RLS ja habilitada).

DROP POLICY IF EXISTS "packaging_sla_overrides_insert_coord" ON public.packaging_sla_overrides;
CREATE POLICY "packaging_sla_overrides_insert_coord"
  ON public.packaging_sla_overrides
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

DROP POLICY IF EXISTS "packaging_sla_overrides_update_coord" ON public.packaging_sla_overrides;
CREATE POLICY "packaging_sla_overrides_update_coord"
  ON public.packaging_sla_overrides
  AS PERMISSIVE
  FOR UPDATE
  TO authenticated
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

DROP POLICY IF EXISTS "packaging_sla_overrides_delete_coord" ON public.packaging_sla_overrides;
CREATE POLICY "packaging_sla_overrides_delete_coord"
  ON public.packaging_sla_overrides
  AS PERMISSIVE
  FOR DELETE
  TO authenticated
  USING (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );
