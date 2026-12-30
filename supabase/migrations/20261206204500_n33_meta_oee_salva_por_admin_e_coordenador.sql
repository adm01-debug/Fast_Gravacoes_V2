-- N33 — a meta de OEE da empresa fica em `business_config.kpi_thresholds.oee_target`
-- e e editada no Painel Executivo (ExecutiveDashboard, botao "Configurar Metas").
-- A policy de escrita so reconhecia `manager`, e `app_private.has_role` compara o
-- papel exato, sem hierarquia: admin — que no resto do sistema pode tudo — abria a
-- tela, via a meta e nao tinha o botao; se chegasse por outra via, o UPDATE
-- voltava sem linha e a tela dizia "Meta salva".
--
-- A escrita passa a exigir papel ativo na sessao, via o mesmo helper das policies
-- reescritas em f184_190 (`public.has_any_active_role()`, que responde pela sessao
-- e nao recebe uid nem papel). A versao anterior desta migration chamava o helper
-- com dois argumentos e falharia ao aplicar.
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
    public.has_any_active_role()
  )
  WITH CHECK (
    public.has_any_active_role()
  );

DROP POLICY IF EXISTS "Gestores podem inserir configs" ON public.business_config;
DROP POLICY IF EXISTS "Gestores, coordenadores e admins inserem configs" ON public.business_config;
CREATE POLICY "Gestores, coordenadores e admins inserem configs"
  ON public.business_config
  AS PERMISSIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_any_active_role()
  );

COMMENT ON POLICY "Gestores, coordenadores e admins atualizam configs" ON public.business_config IS
  'N33: o admin abria o Painel Executivo, salvava a meta de OEE e o UPDATE voltava sem linha; a escrita passa a exigir papel ativo na sessao, como as tabelas reescritas em f184_190.';
