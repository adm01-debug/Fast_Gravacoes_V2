-- N33 (correcao da 20261206204500) — a meta de OEE da empresa fica em
-- `business_config.kpi_thresholds.oee_target` e e editada no Painel Executivo
-- (ExecutiveDashboard, botao "Configurar Metas").
--
-- A 20261206204500 ja esta aplicada em producao e deixou as policies de escrita
-- com `public.has_any_active_role()`: QUALQUER papel ativo (inclusive operator e
-- viewer) gravava a meta da empresa, enquanto o botao da tela so aparece para
-- coordinator, manager e admin. A migration anterior NAO foi editada (ja
-- aplicada); esta a corrige por cima, de forma idempotente.
--
-- Quem grava: coordinator, manager e admin. `app_private.has_role` compara o
-- papel exato (e is_active = true), sem hierarquia, por isso os tres papeis sao
-- enumerados. operator e viewer voltam a ficar de fora.
--
-- Mesmo nome de policy da 20261206204500: DROP IF EXISTS + CREATE nao acumula
-- policy permissiva sobreposta (que seria OR e alargaria o acesso).

DROP POLICY IF EXISTS "Apenas gestores podem atualizar configs" ON public.business_config;
DROP POLICY IF EXISTS "Gestores, coordenadores e admins atualizam configs" ON public.business_config;
CREATE POLICY "Gestores, coordenadores e admins atualizam configs"
  ON public.business_config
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

DROP POLICY IF EXISTS "Gestores podem inserir configs" ON public.business_config;
DROP POLICY IF EXISTS "Gestores, coordenadores e admins inserem configs" ON public.business_config;
CREATE POLICY "Gestores, coordenadores e admins inserem configs"
  ON public.business_config
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (
    app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
    OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
  );

COMMENT ON POLICY "Gestores, coordenadores e admins atualizam configs" ON public.business_config IS
  'N33: so coordinator, manager e admin editam a meta de OEE do Painel Executivo; has_role nao tem hierarquia, por isso os tres papeis sao enumerados.';
