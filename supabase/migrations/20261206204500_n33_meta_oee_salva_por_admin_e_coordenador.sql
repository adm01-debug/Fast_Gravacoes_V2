-- N33 — a meta de OEE da empresa fica em `business_config.kpi_thresholds.oee_target`
-- e e editada no Painel Executivo (ExecutiveDashboard, botao "Configurar Metas").
-- As duas policies de escrita so reconheciam `manager`, e `app_private.has_role`
-- compara o papel exato, sem hierarquia: admin — que no resto do sistema pode
-- tudo — abria a tela, via a meta e nao tinha o botao; se chegasse por outra
-- via, o UPDATE voltava sem linha e a tela dizia "Meta salva".
--
-- Coordenador tambem passa a gravar: ele ja responde pela producao e pelas
-- metas de eficiencia, e as telas de chao de fabrica usam esse mesmo numero.
--
-- Quem NAO entra continua de fora: operator e viewer.
--
-- Idempotente: DROP IF EXISTS + CREATE com o mesmo nome da policy anterior,
-- para nao acumular policies permissivas (policy sobreposta e OR, o que
-- alargaria o acesso sem querer).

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
  'N33: admin e coordenador tambem editam a meta de OEE do Painel Executivo; has_role nao tem hierarquia, por isso os tres papeis sao enumerados.';
