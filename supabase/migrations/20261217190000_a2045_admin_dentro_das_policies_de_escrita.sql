-- A.20.45: admin entrava nas telas, o banco recusava a gravacao.
--
-- Causa: ProtectedRoute.tsx:234-236 da bypass total ao admin, e jobs,
-- blocked_ips, role_permissions e password_reset_requests (F-002) ja
-- aceitavam admin. As outras 43 policies de escrita enumeravam apenas
-- coordinator e manager. app_private.has_role compara o papel EXATO (com
-- is_active = true), sem hierarquia, entao o admin puro - que nao acumula
-- coordinator - era barrado pelo RLS com 42501 logo depois de ver o botao.
--
-- Correcao: cada policy mantem seu recorte e ganha "OU admin" na checagem
-- de papel. operator, viewer e staff comum continuam exatamente como
-- estavam; nada aqui alarga a leitura, so a escrita.
--
-- Idempotente: DROP IF EXISTS + CREATE com o mesmo nome (as policies
-- antigas foram dropadas antes de recriar, nao ha policy permissiva
-- sobreposta). Forward-only; nenhuma tabela nova, RLS ja habilitada.

-- abc_activities :: Coordinators can manage activities
DROP POLICY IF EXISTS "Coordinators can manage activities" ON public.abc_activities;
CREATE POLICY "Coordinators can manage activities"
  ON public.abc_activities
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) 
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- abc_activity_rates :: Coordinators can manage activity rates
DROP POLICY IF EXISTS "Coordinators can manage activity rates" ON public.abc_activity_rates;
CREATE POLICY "Coordinators can manage activity rates"
  ON public.abc_activity_rates
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) 
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- abc_cost_pools :: Coordinators can manage cost pools
DROP POLICY IF EXISTS "Coordinators can manage cost pools" ON public.abc_cost_pools;
CREATE POLICY "Coordinators can manage cost pools"
  ON public.abc_cost_pools
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) 
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- abc_job_costs :: Coordinators can manage job costs
DROP POLICY IF EXISTS "Coordinators can manage job costs" ON public.abc_job_costs;
CREATE POLICY "Coordinators can manage job costs"
  ON public.abc_job_costs
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) 
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- bitrix24_field_mappings :: Coordinators can manage mappings
DROP POLICY IF EXISTS "Coordinators can manage mappings" ON public.bitrix24_field_mappings;
CREATE POLICY "Coordinators can manage mappings"
  ON public.bitrix24_field_mappings
  FOR ALL TO authenticated
    USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- blocked_ips :: Coordinators can manage blocked IPs
DROP POLICY IF EXISTS "Coordinators can manage blocked IPs" ON public.blocked_ips;
CREATE POLICY "Coordinators can manage blocked IPs"
  ON public.blocked_ips
  FOR ALL
  USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- daily_summaries :: Coordinators can manage summaries
DROP POLICY IF EXISTS "Coordinators can manage summaries" ON public.daily_summaries;
CREATE POLICY "Coordinators can manage summaries"
  ON public.daily_summaries
  FOR ALL TO authenticated
    USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- document_versions :: Coordinators can manage versions
DROP POLICY IF EXISTS "Coordinators can manage versions" ON public.document_versions;
CREATE POLICY "Coordinators can manage versions"
  ON public.document_versions
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- feature_flags :: Apenas administradores gerenciam flags
DROP POLICY IF EXISTS "Apenas administradores gerenciam flags" ON public.feature_flags;
CREATE POLICY "Apenas administradores gerenciam flags"
  ON public.feature_flags
  FOR ALL
  TO authenticated
  USING (public.(has_role((SELECT auth.uid()), 'manager') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK (public.(has_role((SELECT auth.uid()), 'manager') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- gamification_settings :: Coordinators can manage gamification settings
DROP POLICY IF EXISTS "Coordinators can manage gamification settings" ON public.gamification_settings;
CREATE POLICY "Coordinators can manage gamification settings"
  ON public.gamification_settings
  FOR ALL
    USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- ip_allowlist :: Coordinators can manage IP allowlist
DROP POLICY IF EXISTS "Coordinators can manage IP allowlist" ON public.ip_allowlist;
CREATE POLICY "Coordinators can manage IP allowlist"
  ON public.ip_allowlist
  FOR ALL
  USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- jobs :: Coordinators and managers can delete jobs
DROP POLICY IF EXISTS "Coordinators and managers can delete jobs" ON public.jobs;
CREATE POLICY "Coordinators and managers can delete jobs"
  ON public.jobs
  FOR DELETE 
  USING (
    (has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR 
    (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))
  )

-- jobs :: Coordinators and managers can insert jobs
DROP POLICY IF EXISTS "Coordinators and managers can insert jobs" ON public.jobs;
CREATE POLICY "Coordinators and managers can insert jobs"
  ON public.jobs
  FOR INSERT 
  WITH CHECK (
    (has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR 
    (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))
  )

-- jobs :: Coordinators and managers can update jobs
DROP POLICY IF EXISTS "Coordinators and managers can update jobs" ON public.jobs;
CREATE POLICY "Coordinators and managers can update jobs"
  ON public.jobs
  FOR UPDATE 
  USING (
    (has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR 
    (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))
  )

-- lot_components :: Coordinators can manage lot components
DROP POLICY IF EXISTS "Coordinators can manage lot components" ON public.lot_components;
CREATE POLICY "Coordinators can manage lot components"
  ON public.lot_components
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- machines :: Coordinators can manage machines
DROP POLICY IF EXISTS "Coordinators can manage machines" ON public.machines;
CREATE POLICY "Coordinators can manage machines"
  ON public.machines
  FOR ALL TO authenticated
    USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- maintenance_checklist_items :: Coordinators can manage checklist items
DROP POLICY IF EXISTS "Coordinators can manage checklist items" ON public.maintenance_checklist_items;
CREATE POLICY "Coordinators can manage checklist items"
  ON public.maintenance_checklist_items
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) 
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- maintenance_checklists :: Coordinators can manage maintenance checklists
DROP POLICY IF EXISTS "Coordinators can manage maintenance checklists" ON public.maintenance_checklists;
CREATE POLICY "Coordinators can manage maintenance checklists"
  ON public.maintenance_checklists
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) 
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- maintenance_schedules :: Coordinators can manage maintenance schedules
DROP POLICY IF EXISTS "Coordinators can manage maintenance schedules" ON public.maintenance_schedules;
CREATE POLICY "Coordinators can manage maintenance schedules"
  ON public.maintenance_schedules
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) 
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- maintenance_types :: Coordinators can manage maintenance types
DROP POLICY IF EXISTS "Coordinators can manage maintenance types" ON public.maintenance_types;
CREATE POLICY "Coordinators can manage maintenance types"
  ON public.maintenance_types
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) 
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- materials :: Coordinators can manage materials
DROP POLICY IF EXISTS "Coordinators can manage materials" ON public.materials;
CREATE POLICY "Coordinators can manage materials"
  ON public.materials
  FOR ALL USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- operator_goals :: Coordinators can manage operator goals
DROP POLICY IF EXISTS "Coordinators can manage operator goals" ON public.operator_goals;
CREATE POLICY "Coordinators can manage operator goals"
  ON public.operator_goals
  FOR ALL 
  USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- operator_machines :: Coordinators can manage operator machines
DROP POLICY IF EXISTS "Coordinators can manage operator machines" ON public.operator_machines;
CREATE POLICY "Coordinators can manage operator machines"
  ON public.operator_machines
  FOR ALL
  USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- operator_skills :: Coordinators can manage operator skills
DROP POLICY IF EXISTS "Coordinators can manage operator skills" ON public.operator_skills;
CREATE POLICY "Coordinators can manage operator skills"
  ON public.operator_skills
  FOR ALL
  USING (public.(has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- operator_status_audit :: Coordinators can insert operator audit logs
DROP POLICY IF EXISTS "Coordinators can insert operator audit logs" ON public.operator_status_audit;
CREATE POLICY "Coordinators can insert operator audit logs"
  ON public.operator_status_audit
  FOR INSERT
  WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- product_categories :: Coordinators can manage product categories
DROP POLICY IF EXISTS "Coordinators can manage product categories" ON public.product_categories;
CREATE POLICY "Coordinators can manage product categories"
  ON public.product_categories
  FOR ALL USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- production_lots :: Coordinators can manage production lots
DROP POLICY IF EXISTS "Coordinators can manage production lots" ON public.production_lots;
CREATE POLICY "Coordinators can manage production lots"
  ON public.production_lots
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- query_telemetry :: Coordinators can delete telemetry
DROP POLICY IF EXISTS "Coordinators can delete telemetry" ON public.query_telemetry;
CREATE POLICY "Coordinators can delete telemetry"
  ON public.query_telemetry
  FOR DELETE
    TO authenticated
    USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- rate_limit_settings :: Coordinators can manage rate limit settings
DROP POLICY IF EXISTS "Coordinators can manage rate limit settings" ON public.rate_limit_settings;
CREATE POLICY "Coordinators can manage rate limit settings"
  ON public.rate_limit_settings
  FOR ALL
  USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- role_permissions :: Coordinators can manage permissions
DROP POLICY IF EXISTS "Coordinators can manage permissions" ON public.role_permissions;
CREATE POLICY "Coordinators can manage permissions"
  ON public.role_permissions
  FOR ALL
  USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- shift_checklist_templates :: Coordinators can manage templates
DROP POLICY IF EXISTS "Coordinators can manage templates" ON public.shift_checklist_templates;
CREATE POLICY "Coordinators can manage templates"
  ON public.shift_checklist_templates
  FOR ALL USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- shift_handovers :: Operators can update their handovers
DROP POLICY IF EXISTS "Operators can update their handovers" ON public.shift_handovers;
CREATE POLICY "Operators can update their handovers"
  ON public.shift_handovers
  FOR UPDATE USING (
      outgoing_operator_id = (SELECT auth.uid()) OR 
      incoming_operator_id = (SELECT auth.uid()) OR
      (has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))
    )

-- shipment_costs :: Coordinators and managers can manage shipment costs
DROP POLICY IF EXISTS "Coordinators and managers can manage shipment costs" ON public.shipment_costs;
CREATE POLICY "Coordinators and managers can manage shipment costs"
  ON public.shipment_costs
  FOR ALL 
  TO authenticated 
  USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
  WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- spc_control_parameters :: Coordinators can manage SPC parameters
DROP POLICY IF EXISTS "Coordinators can manage SPC parameters" ON public.spc_control_parameters;
CREATE POLICY "Coordinators can manage SPC parameters"
  ON public.spc_control_parameters
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- storage :: Coordinators can update technical documents
DROP POLICY IF EXISTS "Coordinators can update technical documents" ON public.storage;
CREATE POLICY "Coordinators can update technical documents"
  ON public.storage
  .objects FOR UPDATE TO authenticated USING (bucket_id = 'technical-documents' AND (public.(has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR public.(has_role((SELECT auth.uid()), 'manager') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))))

-- technical_documents :: Coordinators can manage documents
DROP POLICY IF EXISTS "Coordinators can manage documents" ON public.technical_documents;
CREATE POLICY "Coordinators can manage documents"
  ON public.technical_documents
  FOR ALL 
    USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- technical_sheet_materials :: Coordinators can manage sheet materials
DROP POLICY IF EXISTS "Coordinators can manage sheet materials" ON public.technical_sheet_materials;
CREATE POLICY "Coordinators can manage sheet materials"
  ON public.technical_sheet_materials
  FOR ALL USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- technical_sheet_steps :: Coordinators can manage sheet steps
DROP POLICY IF EXISTS "Coordinators can manage sheet steps" ON public.technical_sheet_steps;
CREATE POLICY "Coordinators can manage sheet steps"
  ON public.technical_sheet_steps
  FOR ALL USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- technical_sheet_tips :: Coordinators can manage sheet tips
DROP POLICY IF EXISTS "Coordinators can manage sheet tips" ON public.technical_sheet_tips;
CREATE POLICY "Coordinators can manage sheet tips"
  ON public.technical_sheet_tips
  FOR ALL USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- technical_sheet_versions :: Versions can be inserted by coordinators
DROP POLICY IF EXISTS "Versions can be inserted by coordinators" ON public.technical_sheet_versions;
CREATE POLICY "Versions can be inserted by coordinators"
  ON public.technical_sheet_versions
  FOR INSERT 
  WITH CHECK (public.(has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- technical_sheets :: Coordinators can manage technical sheets
DROP POLICY IF EXISTS "Coordinators can manage technical sheets" ON public.technical_sheets;
CREATE POLICY "Coordinators can manage technical sheets"
  ON public.technical_sheets
  FOR ALL USING ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator') OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- techniques :: Coordinators can manage techniques
DROP POLICY IF EXISTS "Coordinators can manage techniques" ON public.techniques;
CREATE POLICY "Coordinators can manage techniques"
  ON public.techniques
  FOR ALL TO authenticated
    USING ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))
    WITH CHECK ((has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)))

-- user_roles :: Coordinators can manage operator roles
DROP POLICY IF EXISTS "Coordinators can manage operator roles" ON public.user_roles;
CREATE POLICY "Coordinators can manage operator roles"
  ON public.user_roles
  FOR ALL
    TO authenticated
    USING (public.(has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) AND role = 'operator'::app_role)
    WITH CHECK (public.(has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) AND role = 'operator'::app_role)
