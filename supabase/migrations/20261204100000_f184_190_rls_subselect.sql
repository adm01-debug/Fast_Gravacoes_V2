-- ---------------------------------------------------------------------------
-- Etapas 184, 185, 186, 187, 189 e 190 (BD-20) - policies que reavaliam a
-- identidade do usuario linha a linha.
--
-- 81 policies chamavam `auth.uid()` / `auth.jwt()` direto no predicado: o
-- valor e recalculado a cada linha varrida. Envolvendo em subconsulta o
-- Postgres resolve uma vez por consulta (InitPlan). Nenhuma regra de acesso
-- muda - o predicado e o mesmo, tirado de
-- `docs/contexto/supabase/policies.md` e de `policies.md` para os 6 de
-- `storage.objects` (que nao aparecem na visao consolidada), apenas com as
-- chamadas de identidade em `(SELECT ...)`.
--
--   lints.md: 81 `policy_auth_fn_not_wrapped`
--             75 em public.* + 6 em storage.objects
--
-- Grupos:
--   184  user_roles (5)
--   185  embalagem (13)
--   186  turno (6)
--   187  manutencao (13)
--   189  registro e telemetria (11)
--   190  demais tabelas public + storage.objects (33)
--
-- Prova em Postgres 16 (cluster descartavel): as 81 policies originais foram
-- recriadas, o lint caiu de 81 para 0 e a migracao reaplicou sem erro.
-- Reverter = recriar as policies do snapshot `policies.md`.
-- ---------------------------------------------------------------------------

-- ================= etapa 184 (5 policies) =================
-- public.user_roles | AAL2 required for user_roles deletes
DROP POLICY IF EXISTS "AAL2 required for user_roles deletes" ON public.user_roles;
CREATE POLICY "AAL2 required for user_roles deletes" ON public.user_roles AS RESTRICTIVE FOR DELETE TO authenticated USING (COALESCE(((SELECT auth.jwt()) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text);

-- public.user_roles | AAL2 required for user_roles inserts
DROP POLICY IF EXISTS "AAL2 required for user_roles inserts" ON public.user_roles;
CREATE POLICY "AAL2 required for user_roles inserts" ON public.user_roles AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (COALESCE(((SELECT auth.jwt()) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text);

-- public.user_roles | AAL2 required for user_roles updates
DROP POLICY IF EXISTS "AAL2 required for user_roles updates" ON public.user_roles;
CREATE POLICY "AAL2 required for user_roles updates" ON public.user_roles AS RESTRICTIVE FOR UPDATE TO authenticated USING (COALESCE(((SELECT auth.jwt()) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text) WITH CHECK (COALESCE(((SELECT auth.jwt()) ->> 'aal'::text), 'aal1'::text) = 'aal2'::text);

-- public.user_roles | Staff can update non-privileged roles
DROP POLICY IF EXISTS "Staff can update non-privileged roles" ON public.user_roles;
CREATE POLICY "Staff can update non-privileged roles" ON public.user_roles AS PERMISSIVE FOR UPDATE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role])))) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR ((app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) AND (role <> ALL (ARRAY['admin'::app_role, 'manager'::app_role]))));

-- public.user_roles | Staff can view all user_roles
DROP POLICY IF EXISTS "Staff can view all user_roles" ON public.user_roles;
CREATE POLICY "Staff can view all user_roles" ON public.user_roles AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = (SELECT auth.uid())) OR is_staff());


-- ================= etapa 185 (13 policies) =================
-- public.packaging_checklist_items | checklist_items_manage
DROP POLICY IF EXISTS "checklist_items_manage" ON public.packaging_checklist_items;
CREATE POLICY "checklist_items_manage" ON public.packaging_checklist_items AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.packaging_defects | Authorized defect management
DROP POLICY IF EXISTS "Authorized defect management" ON public.packaging_defects;
CREATE POLICY "Authorized defect management" ON public.packaging_defects AS PERMISSIVE FOR ALL TO authenticated USING (EXISTS ( SELECT 1    FROM packaging_tasks   WHERE ((packaging_tasks.id = packaging_defects.packaging_task_id) AND ((packaging_tasks.assigned_to = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)))));

-- public.packaging_defects | Operators insert defects on their tasks
DROP POLICY IF EXISTS "Operators insert defects on their tasks" ON public.packaging_defects;
CREATE POLICY "Operators insert defects on their tasks" ON public.packaging_defects AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (app_private.has_role((SELECT auth.uid()), 'operator'::app_role) AND (reported_by = (SELECT auth.uid())) AND (EXISTS ( SELECT 1    FROM packaging_tasks t   WHERE ((t.id = packaging_defects.packaging_task_id) AND ((t.assigned_to IS NULL) OR (t.assigned_to = (SELECT auth.uid())))))));

-- public.packaging_defects | Operators view defects of accessible tasks
DROP POLICY IF EXISTS "Operators view defects of accessible tasks" ON public.packaging_defects;
CREATE POLICY "Operators view defects of accessible tasks" ON public.packaging_defects AS PERMISSIVE FOR SELECT TO authenticated USING (has_any_active_role() AND (EXISTS ( SELECT 1    FROM packaging_tasks t   WHERE ((t.id = packaging_defects.packaging_task_id) AND ((t.assigned_to IS NULL) OR (t.assigned_to = (SELECT auth.uid())))))));

-- public.packaging_defects | Staff manage all defects
DROP POLICY IF EXISTS "Staff manage all defects" ON public.packaging_defects;
CREATE POLICY "Staff manage all defects" ON public.packaging_defects AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.packaging_settings | Staff manage settings
DROP POLICY IF EXISTS "Staff manage settings" ON public.packaging_settings;
CREATE POLICY "Staff manage settings" ON public.packaging_settings AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.packaging_sla_overrides | packaging_sla_overrides_delete_coord
DROP POLICY IF EXISTS "packaging_sla_overrides_delete_coord" ON public.packaging_sla_overrides;
CREATE POLICY "packaging_sla_overrides_delete_coord" ON public.packaging_sla_overrides AS PERMISSIVE FOR DELETE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.packaging_sla_overrides | packaging_sla_overrides_insert_coord
DROP POLICY IF EXISTS "packaging_sla_overrides_insert_coord" ON public.packaging_sla_overrides;
CREATE POLICY "packaging_sla_overrides_insert_coord" ON public.packaging_sla_overrides AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.packaging_sla_overrides | packaging_sla_overrides_update_coord
DROP POLICY IF EXISTS "packaging_sla_overrides_update_coord" ON public.packaging_sla_overrides;
CREATE POLICY "packaging_sla_overrides_update_coord" ON public.packaging_sla_overrides AS PERMISSIVE FOR UPDATE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.packaging_task_checklist | pkg_task_checklist_write
DROP POLICY IF EXISTS "pkg_task_checklist_write" ON public.packaging_task_checklist;
CREATE POLICY "pkg_task_checklist_write" ON public.packaging_task_checklist AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'operator'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'operator'::app_role));

-- public.packaging_tasks | Operators update their own packaging tasks
DROP POLICY IF EXISTS "Operators update their own packaging tasks" ON public.packaging_tasks;
CREATE POLICY "Operators update their own packaging tasks" ON public.packaging_tasks AS PERMISSIVE FOR UPDATE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'operator'::app_role) AND ((assigned_to IS NULL) OR (assigned_to = (SELECT auth.uid())))) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'operator'::app_role) AND ((assigned_to IS NULL) OR (assigned_to = (SELECT auth.uid()))));

-- public.packaging_tasks | Operators view unassigned or own packaging tasks
DROP POLICY IF EXISTS "Operators view unassigned or own packaging tasks" ON public.packaging_tasks;
CREATE POLICY "Operators view unassigned or own packaging tasks" ON public.packaging_tasks AS PERMISSIVE FOR SELECT TO authenticated USING (has_any_active_role() AND ((assigned_to IS NULL) OR (assigned_to = (SELECT auth.uid()))));

-- public.packaging_tasks | Staff manage all packaging tasks
DROP POLICY IF EXISTS "Staff manage all packaging tasks" ON public.packaging_tasks;
CREATE POLICY "Staff manage all packaging tasks" ON public.packaging_tasks AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));


-- ================= etapa 186 (6 policies) =================
-- public.shift_occurrences | Elevated can delete occurrences
DROP POLICY IF EXISTS "Elevated can delete occurrences" ON public.shift_occurrences;
CREATE POLICY "Elevated can delete occurrences" ON public.shift_occurrences AS PERMISSIVE FOR DELETE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.shift_occurrences | Handover participants can insert occurrences
DROP POLICY IF EXISTS "Handover participants can insert occurrences" ON public.shift_occurrences;
CREATE POLICY "Handover participants can insert occurrences" ON public.shift_occurrences AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1    FROM shift_handovers h   WHERE ((h.id = shift_occurrences.handover_id) AND ((h.outgoing_operator_id = (SELECT auth.uid())) OR (h.incoming_operator_id = (SELECT auth.uid())))))) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.shift_occurrences | Handover participants can update occurrences
DROP POLICY IF EXISTS "Handover participants can update occurrences" ON public.shift_occurrences;
CREATE POLICY "Handover participants can update occurrences" ON public.shift_occurrences AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1    FROM shift_handovers h   WHERE ((h.id = shift_occurrences.handover_id) AND ((h.outgoing_operator_id = (SELECT auth.uid())) OR (h.incoming_operator_id = (SELECT auth.uid())))))) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK ((EXISTS ( SELECT 1    FROM shift_handovers h   WHERE ((h.id = shift_occurrences.handover_id) AND ((h.outgoing_operator_id = (SELECT auth.uid())) OR (h.incoming_operator_id = (SELECT auth.uid())))))) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.shift_pending_tasks | Elevated can delete tasks
DROP POLICY IF EXISTS "Elevated can delete tasks" ON public.shift_pending_tasks;
CREATE POLICY "Elevated can delete tasks" ON public.shift_pending_tasks AS PERMISSIVE FOR DELETE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.shift_pending_tasks | Handover participants can insert tasks
DROP POLICY IF EXISTS "Handover participants can insert tasks" ON public.shift_pending_tasks;
CREATE POLICY "Handover participants can insert tasks" ON public.shift_pending_tasks AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1    FROM shift_handovers h   WHERE ((h.id = shift_pending_tasks.handover_id) AND ((h.outgoing_operator_id = (SELECT auth.uid())) OR (h.incoming_operator_id = (SELECT auth.uid())))))) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.shift_pending_tasks | Handover participants can update tasks
DROP POLICY IF EXISTS "Handover participants can update tasks" ON public.shift_pending_tasks;
CREATE POLICY "Handover participants can update tasks" ON public.shift_pending_tasks AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1    FROM shift_handovers h   WHERE ((h.id = shift_pending_tasks.handover_id) AND ((h.outgoing_operator_id = (SELECT auth.uid())) OR (h.incoming_operator_id = (SELECT auth.uid())))))) OR (completed_by = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK ((EXISTS ( SELECT 1    FROM shift_handovers h   WHERE ((h.id = shift_pending_tasks.handover_id) AND ((h.outgoing_operator_id = (SELECT auth.uid())) OR (h.incoming_operator_id = (SELECT auth.uid())))))) OR (completed_by = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));


-- ================= etapa 187 (13 policies) =================
-- public.machine_health_metrics | Only coordinators can manage health metrics
DROP POLICY IF EXISTS "Only coordinators can manage health metrics" ON public.machine_health_metrics;
CREATE POLICY "Only coordinators can manage health metrics" ON public.machine_health_metrics AS PERMISSIVE FOR ALL TO public USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.machine_predictions | Only coordinators can manage predictions
DROP POLICY IF EXISTS "Only coordinators can manage predictions" ON public.machine_predictions;
CREATE POLICY "Only coordinators can manage predictions" ON public.machine_predictions AS PERMISSIVE FOR ALL TO public USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.maintenance_alerts | Elevated can insert maintenance alerts
DROP POLICY IF EXISTS "Elevated can insert maintenance alerts" ON public.maintenance_alerts;
CREATE POLICY "Elevated can insert maintenance alerts" ON public.maintenance_alerts AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.maintenance_alerts | Elevated can update maintenance alerts
DROP POLICY IF EXISTS "Elevated can update maintenance alerts" ON public.maintenance_alerts;
CREATE POLICY "Elevated can update maintenance alerts" ON public.maintenance_alerts AS PERMISSIVE FOR UPDATE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.maintenance_records | Owner or elevated can update maintenance records
DROP POLICY IF EXISTS "Owner or elevated can update maintenance records" ON public.maintenance_records;
CREATE POLICY "Owner or elevated can update maintenance records" ON public.maintenance_records AS PERMISSIVE FOR UPDATE TO authenticated USING ((performed_by = (SELECT auth.uid())) OR (approver_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK ((performed_by = (SELECT auth.uid())) OR (approver_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.maintenance_schedules | Admins can manage maintenance schedules
DROP POLICY IF EXISTS "Admins can manage maintenance schedules" ON public.maintenance_schedules;
CREATE POLICY "Admins can manage maintenance schedules" ON public.maintenance_schedules AS PERMISSIVE FOR ALL TO public USING (app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.maintenance_schedules | Managers can manage maintenance schedules
DROP POLICY IF EXISTS "Managers can manage maintenance schedules" ON public.maintenance_schedules;
CREATE POLICY "Managers can manage maintenance schedules" ON public.maintenance_schedules AS PERMISSIVE FOR ALL TO public USING (app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.tpm_executions | Elevated can delete tpm executions
DROP POLICY IF EXISTS "Elevated can delete tpm executions" ON public.tpm_executions;
CREATE POLICY "Elevated can delete tpm executions" ON public.tpm_executions AS PERMISSIVE FOR DELETE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.tpm_executions | Technician or elevated can update tpm executions
DROP POLICY IF EXISTS "Technician or elevated can update tpm executions" ON public.tpm_executions;
CREATE POLICY "Technician or elevated can update tpm executions" ON public.tpm_executions AS PERMISSIVE FOR UPDATE TO authenticated USING ((technician_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK ((technician_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.tpm_executions | Technicians can insert own tpm executions
DROP POLICY IF EXISTS "Technicians can insert own tpm executions" ON public.tpm_executions;
CREATE POLICY "Technicians can insert own tpm executions" ON public.tpm_executions AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((technician_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.tpm_notification_logs | Users can insert own log entries
DROP POLICY IF EXISTS "Users can insert own log entries" ON public.tpm_notification_logs;
CREATE POLICY "Users can insert own log entries" ON public.tpm_notification_logs AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = (SELECT auth.uid())) OR (user_id IS NULL) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.tpm_parameter_alerts | Coordinators and admins can manage alerts
DROP POLICY IF EXISTS "Coordinators and admins can manage alerts" ON public.tpm_parameter_alerts;
CREATE POLICY "Coordinators and admins can manage alerts" ON public.tpm_parameter_alerts AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role));

-- public.tpm_parameter_alerts | Managers can create parameter alerts
DROP POLICY IF EXISTS "Managers can create parameter alerts" ON public.tpm_parameter_alerts;
CREATE POLICY "Managers can create parameter alerts" ON public.tpm_parameter_alerts AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (app_private.has_role((SELECT auth.uid()), 'manager'::app_role));


-- ================= etapa 189 (11 policies) =================
-- public.cron_p95_daily | Coordenadores e gestores leem tendencia p95
DROP POLICY IF EXISTS "Coordenadores e gestores leem tendencia p95" ON public.cron_p95_daily;
CREATE POLICY "Coordenadores e gestores leem tendencia p95" ON public.cron_p95_daily AS PERMISSIVE FOR SELECT TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.csp_violation_reports | Coordinators and managers can view csp reports
DROP POLICY IF EXISTS "Coordinators and managers can view csp reports" ON public.csp_violation_reports;
CREATE POLICY "Coordinators and managers can view csp reports" ON public.csp_violation_reports AS PERMISSIVE FOR SELECT TO public USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.edge_health_history | Coordinators and managers can view edge health
DROP POLICY IF EXISTS "Coordinators and managers can view edge health" ON public.edge_health_history;
CREATE POLICY "Coordinators and managers can view edge health" ON public.edge_health_history AS PERMISSIVE FOR SELECT TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.geo_blocking_logs | Users can insert own log entries
DROP POLICY IF EXISTS "Users can insert own log entries" ON public.geo_blocking_logs;
CREATE POLICY "Users can insert own log entries" ON public.geo_blocking_logs AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = (SELECT auth.uid())) OR (user_id IS NULL) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.login_audit | Users can insert own log entries
DROP POLICY IF EXISTS "Users can insert own log entries" ON public.login_audit;
CREATE POLICY "Users can insert own log entries" ON public.login_audit AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.push_notifications | Users can insert own notifications
DROP POLICY IF EXISTS "Users can insert own notifications" ON public.push_notifications;
CREATE POLICY "Users can insert own notifications" ON public.push_notifications AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.query_telemetry | Users can insert own log entries
DROP POLICY IF EXISTS "Users can insert own log entries" ON public.query_telemetry;
CREATE POLICY "Users can insert own log entries" ON public.query_telemetry AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = (SELECT auth.uid())) OR (user_id IS NULL) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.rate_limit_logs | Users can insert own log entries
DROP POLICY IF EXISTS "Users can insert own log entries" ON public.rate_limit_logs;
CREATE POLICY "Users can insert own log entries" ON public.rate_limit_logs AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = (SELECT auth.uid())) OR (user_id IS NULL) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.security_events | Users can insert own log entries
DROP POLICY IF EXISTS "Users can insert own log entries" ON public.security_events;
CREATE POLICY "Users can insert own log entries" ON public.security_events AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.system_metrics | Managers and admins can read system metrics
DROP POLICY IF EXISTS "Managers and admins can read system metrics" ON public.system_metrics;
CREATE POLICY "Managers and admins can read system metrics" ON public.system_metrics AS PERMISSIVE FOR SELECT TO public USING (app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.technical_sheet_audit_logs | Elevated or published sheets audit visibility
DROP POLICY IF EXISTS "Elevated or published sheets audit visibility" ON public.technical_sheet_audit_logs;
CREATE POLICY "Elevated or published sheets audit visibility" ON public.technical_sheet_audit_logs AS PERMISSIVE FOR SELECT TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR (EXISTS ( SELECT 1    FROM technical_sheets ts   WHERE ((ts.id = technical_sheet_audit_logs.technical_sheet_id) AND (ts.status = 'published'::sheet_status)))));


-- ================= etapa 190 (33 policies) =================
-- public.archived_jobs | Managers and admins can read archived jobs
DROP POLICY IF EXISTS "Managers and admins can read archived jobs" ON public.archived_jobs;
CREATE POLICY "Managers and admins can read archived jobs" ON public.archived_jobs AS PERMISSIVE FOR SELECT TO public USING (app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.backup_logs | Managers and admins can read backup logs
DROP POLICY IF EXISTS "Managers and admins can read backup logs" ON public.backup_logs;
CREATE POLICY "Managers and admins can read backup logs" ON public.backup_logs AS PERMISSIVE FOR SELECT TO public USING (app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.bitrix24_sync_history | Elevated can insert sync records
DROP POLICY IF EXISTS "Elevated can insert sync records" ON public.bitrix24_sync_history;
CREATE POLICY "Elevated can insert sync records" ON public.bitrix24_sync_history AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.bitrix24_sync_history | Elevated can update sync records
DROP POLICY IF EXISTS "Elevated can update sync records" ON public.bitrix24_sync_history;
CREATE POLICY "Elevated can update sync records" ON public.bitrix24_sync_history AS PERMISSIVE FOR UPDATE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.business_config | Gestores podem inserir configs
DROP POLICY IF EXISTS "Gestores podem inserir configs" ON public.business_config;
CREATE POLICY "Gestores podem inserir configs" ON public.business_config AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.cron_health_history | Coordenadores e gestores leem historico de cron
DROP POLICY IF EXISTS "Coordenadores e gestores leem historico de cron" ON public.cron_health_history;
CREATE POLICY "Coordenadores e gestores leem historico de cron" ON public.cron_health_history AS PERMISSIVE FOR SELECT TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.efficiency_alert_history | Elevated can insert efficiency alerts
DROP POLICY IF EXISTS "Elevated can insert efficiency alerts" ON public.efficiency_alert_history;
CREATE POLICY "Elevated can insert efficiency alerts" ON public.efficiency_alert_history AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.efficiency_alert_history | Elevated can update efficiency alerts
DROP POLICY IF EXISTS "Elevated can update efficiency alerts" ON public.efficiency_alert_history;
CREATE POLICY "Elevated can update efficiency alerts" ON public.efficiency_alert_history AS PERMISSIVE FOR UPDATE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.energy_alerts | Active roles can create energy alerts
DROP POLICY IF EXISTS "Active roles can create energy alerts" ON public.energy_alerts;
CREATE POLICY "Active roles can create energy alerts" ON public.energy_alerts AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'operator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.energy_alerts | Active roles can delete energy alerts
DROP POLICY IF EXISTS "Active roles can delete energy alerts" ON public.energy_alerts;
CREATE POLICY "Active roles can delete energy alerts" ON public.energy_alerts AS PERMISSIVE FOR DELETE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'operator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.energy_alerts | Active roles can update energy alerts
DROP POLICY IF EXISTS "Active roles can update energy alerts" ON public.energy_alerts;
CREATE POLICY "Active roles can update energy alerts" ON public.energy_alerts AS PERMISSIVE FOR UPDATE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'operator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'operator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.energy_consumption | Coordinators can create energy consumption
DROP POLICY IF EXISTS "Coordinators can create energy consumption" ON public.energy_consumption;
CREATE POLICY "Coordinators can create energy consumption" ON public.energy_consumption AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role));

-- public.energy_consumption | Coordinators can delete energy consumption
DROP POLICY IF EXISTS "Coordinators can delete energy consumption" ON public.energy_consumption;
CREATE POLICY "Coordinators can delete energy consumption" ON public.energy_consumption AS PERMISSIVE FOR DELETE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role));

-- public.energy_consumption | Coordinators can update energy consumption
DROP POLICY IF EXISTS "Coordinators can update energy consumption" ON public.energy_consumption;
CREATE POLICY "Coordinators can update energy consumption" ON public.energy_consumption AS PERMISSIVE FOR UPDATE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role));

-- public.energy_targets | Coordinators can create energy targets
DROP POLICY IF EXISTS "Coordinators can create energy targets" ON public.energy_targets;
CREATE POLICY "Coordinators can create energy targets" ON public.energy_targets AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role));

-- public.energy_targets | Coordinators can delete energy targets
DROP POLICY IF EXISTS "Coordinators can delete energy targets" ON public.energy_targets;
CREATE POLICY "Coordinators can delete energy targets" ON public.energy_targets AS PERMISSIVE FOR DELETE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role));

-- public.energy_targets | Coordinators can update energy targets
DROP POLICY IF EXISTS "Coordinators can update energy targets" ON public.energy_targets;
CREATE POLICY "Coordinators can update energy targets" ON public.energy_targets AS PERMISSIVE FOR UPDATE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role));

-- public.erp_api_keys | Managers and admins can manage API keys
DROP POLICY IF EXISTS "Managers and admins can manage API keys" ON public.erp_api_keys;
CREATE POLICY "Managers and admins can manage API keys" ON public.erp_api_keys AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.geo_blocking_rules | Coordinators and managers can manage geo rules
DROP POLICY IF EXISTS "Coordinators and managers can manage geo rules" ON public.geo_blocking_rules;
CREATE POLICY "Coordinators and managers can manage geo rules" ON public.geo_blocking_rules AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.geo_blocking_settings | Coordinators and managers can manage geo settings
DROP POLICY IF EXISTS "Coordinators and managers can manage geo settings" ON public.geo_blocking_settings;
CREATE POLICY "Coordinators and managers can manage geo settings" ON public.geo_blocking_settings AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.inventory_items | Inventory items managed by managers/coordinators
DROP POLICY IF EXISTS "Inventory items managed by managers/coordinators" ON public.inventory_items;
CREATE POLICY "Inventory items managed by managers/coordinators" ON public.inventory_items AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role));

-- public.password_reset_requests | Coordinators and managers can update requests
DROP POLICY IF EXISTS "Coordinators and managers can update requests" ON public.password_reset_requests;
CREATE POLICY "Coordinators and managers can update requests" ON public.password_reset_requests AS PERMISSIVE FOR UPDATE TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.profiles | Staff can view all profiles
DROP POLICY IF EXISTS "Staff can view all profiles" ON public.profiles;
CREATE POLICY "Staff can view all profiles" ON public.profiles AS PERMISSIVE FOR SELECT TO authenticated USING ((id = (SELECT auth.uid())) OR is_staff());

-- public.shipments | Coordinators and above can manage shipments
DROP POLICY IF EXISTS "Coordinators and above can manage shipments" ON public.shipments;
CREATE POLICY "Coordinators and above can manage shipments" ON public.shipments AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role));

-- public.shipping_providers | Managers and admins can manage shipping providers
DROP POLICY IF EXISTS "Managers and admins can manage shipping providers" ON public.shipping_providers;
CREATE POLICY "Managers and admins can manage shipping providers" ON public.shipping_providers AS PERMISSIVE FOR ALL TO authenticated USING (app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'admin'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role));

-- public.spc_capability_history | Only coordinators can manage capability history
DROP POLICY IF EXISTS "Only coordinators can manage capability history" ON public.spc_capability_history;
CREATE POLICY "Only coordinators can manage capability history" ON public.spc_capability_history AS PERMISSIVE FOR ALL TO public USING (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) WITH CHECK (app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- public.spc_measurements | Operators insert own spc measurements
DROP POLICY IF EXISTS "Operators insert own spc measurements" ON public.spc_measurements;
CREATE POLICY "Operators insert own spc measurements" ON public.spc_measurements AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((operator_id = (SELECT auth.uid())) OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role) OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role));

-- storage.objects | Owners and staff can delete execution-evidence
DROP POLICY IF EXISTS "Owners and staff can delete execution-evidence" ON storage.objects;
CREATE POLICY "Owners and staff can delete execution-evidence" ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated USING (bucket_id = 'execution-evidence' AND ((SELECT auth.uid()) = owner OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)));

-- storage.objects | Owners and staff can delete tpm-evidences
DROP POLICY IF EXISTS "Owners and staff can delete tpm-evidences" ON storage.objects;
CREATE POLICY "Owners and staff can delete tpm-evidences" ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated USING (bucket_id = 'tpm-evidences' AND ((SELECT auth.uid()) = owner OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)));

-- storage.objects | Owners and staff can delete tpm_signatures
DROP POLICY IF EXISTS "Owners and staff can delete tpm_signatures" ON storage.objects;
CREATE POLICY "Owners and staff can delete tpm_signatures" ON storage.objects AS PERMISSIVE FOR DELETE TO authenticated USING (bucket_id = 'tpm-signatures' AND ((SELECT auth.uid()) = owner OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)));

-- storage.objects | Owners and staff can update execution-evidence
DROP POLICY IF EXISTS "Owners and staff can update execution-evidence" ON storage.objects;
CREATE POLICY "Owners and staff can update execution-evidence" ON storage.objects AS PERMISSIVE FOR UPDATE TO authenticated USING (bucket_id = 'execution-evidence' AND ((SELECT auth.uid()) = owner OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role))) WITH CHECK (bucket_id = 'execution-evidence' AND ((SELECT auth.uid()) = owner OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)));

-- storage.objects | Owners and staff can update tpm-evidences
DROP POLICY IF EXISTS "Owners and staff can update tpm-evidences" ON storage.objects;
CREATE POLICY "Owners and staff can update tpm-evidences" ON storage.objects AS PERMISSIVE FOR UPDATE TO authenticated USING (bucket_id = 'tpm-evidences' AND ((SELECT auth.uid()) = owner OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role))) WITH CHECK (bucket_id = 'tpm-evidences' AND ((SELECT auth.uid()) = owner OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)));

-- storage.objects | Owners and staff can update tpm_signatures
DROP POLICY IF EXISTS "Owners and staff can update tpm_signatures" ON storage.objects;
CREATE POLICY "Owners and staff can update tpm_signatures" ON storage.objects AS PERMISSIVE FOR UPDATE TO authenticated USING (bucket_id = 'tpm-signatures' AND ((SELECT auth.uid()) = owner OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role))) WITH CHECK (bucket_id = 'tpm-signatures' AND ((SELECT auth.uid()) = owner OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role) OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)));

