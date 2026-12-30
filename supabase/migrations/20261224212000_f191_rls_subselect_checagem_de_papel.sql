-- ---------------------------------------------------------------------------
-- Etapa 191 (BD-20) - checagem de papel reavaliada linha a linha nas tabelas
-- de maior trafego.
--
-- A etapa 184-190 (20261204100000) envolveu `auth.uid()` / `auth.jwt()` em
-- subconsulta, mas deixou as funcoes de papel soltas no predicado:
-- `has_role(...)`, `app_private.has_role(...)` e `has_any_active_role()`
-- continuam sendo chamadas uma vez por linha varrida. Envolvendo a chamada
-- inteira em `(SELECT ...)` o Postgres a resolve uma vez por consulta
-- (InitPlan). Todas essas funcoes sao `stable` (functions.md), entao o
-- resultado e o mesmo.
--
-- Nenhuma regra de acesso muda: cada predicado foi copiado de
-- `docs/contexto/supabase/policies.md` e so recebeu o envelopamento.
--
-- Escopo (22 policies), por trafego em `stats.md` + os apontamentos
-- `policy_auth_fn_not_wrapped` de `lints.md`:
--   jobs (5), role_permissions (2), inventory_items (2),
--   push_notifications (1), blocked_ips (2), qr_scan_history (1),
--   first_piece_approvals (3), technical_message_feedback (4),
--   technical_sheet_checklist_progress (2)
--
-- Fora do escopo de proposito:
--   - public.user_roles e public.erp_api_keys: a PR #1187 mexe nas duas.
--   - public.login_lockouts: a unica policy tem predicado `false`.
--   - as 3 policies de push_notifications e a de INSERT de qr_scan_history
--     que ja sao so `(SELECT auth.uid()) = coluna`.
-- ---------------------------------------------------------------------------

-- ================= public.jobs (5 policies) =================
DROP POLICY IF EXISTS "Authenticated users can view jobs" ON public.jobs;
CREATE POLICY "Authenticated users can view jobs" ON public.jobs AS PERMISSIVE FOR SELECT TO authenticated USING ((SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (SELECT has_any_active_role()));

DROP POLICY IF EXISTS "Coordinators and managers can delete jobs" ON public.jobs;
CREATE POLICY "Coordinators and managers can delete jobs" ON public.jobs AS PERMISSIVE FOR DELETE TO public USING ((SELECT has_role((SELECT auth.uid()), 'coordinator'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR ((SELECT has_role((SELECT auth.uid()), 'manager'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role))));

DROP POLICY IF EXISTS "Coordinators and managers can insert jobs" ON public.jobs;
CREATE POLICY "Coordinators and managers can insert jobs" ON public.jobs AS PERMISSIVE FOR INSERT TO public WITH CHECK ((SELECT has_role((SELECT auth.uid()), 'coordinator'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR ((SELECT has_role((SELECT auth.uid()), 'manager'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role))));

DROP POLICY IF EXISTS "Coordinators and managers can update jobs" ON public.jobs;
CREATE POLICY "Coordinators and managers can update jobs" ON public.jobs AS PERMISSIVE FOR UPDATE TO public USING ((SELECT has_role((SELECT auth.uid()), 'coordinator'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR ((SELECT has_role((SELECT auth.uid()), 'manager'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role))));

DROP POLICY IF EXISTS "Operators can update jobs on assigned machines" ON public.jobs;
CREATE POLICY "Operators can update jobs on assigned machines" ON public.jobs AS PERMISSIVE FOR UPDATE TO authenticated USING ((SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR ((SELECT app_private.has_role((SELECT auth.uid()), 'operator'::app_role)) AND (machine_id IN ( SELECT operator_machines.machine_id FROM operator_machines WHERE (operator_machines.operator_id = (SELECT auth.uid()))))));

-- ================= public.role_permissions (2 policies) =================
DROP POLICY IF EXISTS "Authenticated users can view permissions" ON public.role_permissions;
CREATE POLICY "Authenticated users can view permissions" ON public.role_permissions AS PERMISSIVE FOR SELECT TO authenticated USING ((SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (SELECT has_any_active_role()));

DROP POLICY IF EXISTS "Coordinators can manage permissions" ON public.role_permissions;
CREATE POLICY "Coordinators can manage permissions" ON public.role_permissions AS PERMISSIVE FOR ALL TO public USING ((SELECT has_role((SELECT auth.uid()), 'coordinator'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) WITH CHECK ((SELECT has_role((SELECT auth.uid()), 'coordinator'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));

-- ================= public.inventory_items (2 policies) =================
DROP POLICY IF EXISTS "Active roles can view inventory items" ON public.inventory_items;
CREATE POLICY "Active roles can view inventory items" ON public.inventory_items AS PERMISSIVE FOR SELECT TO authenticated USING ((SELECT has_any_active_role()));

DROP POLICY IF EXISTS "Inventory items managed by managers/coordinators" ON public.inventory_items;
CREATE POLICY "Inventory items managed by managers/coordinators" ON public.inventory_items AS PERMISSIVE FOR ALL TO authenticated USING ((SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role))) WITH CHECK ((SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)));

-- ================= public.push_notifications (1 policy) =================
DROP POLICY IF EXISTS "Users can insert own notifications" ON public.push_notifications;
CREATE POLICY "Users can insert own notifications" ON public.push_notifications AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((user_id = (SELECT auth.uid())) OR (SELECT app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'manager'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));

-- ================= public.blocked_ips (2 policies) =================
DROP POLICY IF EXISTS "Coordinators can manage blocked IPs" ON public.blocked_ips;
CREATE POLICY "Coordinators can manage blocked IPs" ON public.blocked_ips AS PERMISSIVE FOR ALL TO public USING ((SELECT has_role((SELECT auth.uid()), 'coordinator'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role))) WITH CHECK ((SELECT has_role((SELECT auth.uid()), 'coordinator'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)));

DROP POLICY IF EXISTS "Managers can view blocked IPs" ON public.blocked_ips;
CREATE POLICY "Managers can view blocked IPs" ON public.blocked_ips AS PERMISSIVE FOR SELECT TO public USING ((SELECT app_private.has_role((SELECT auth.uid()), 'admin'::app_role)) OR (SELECT app_private.has_role((SELECT auth.uid()), 'manager'::app_role)));

-- ================= public.qr_scan_history (1 policy) =================
DROP POLICY IF EXISTS "Authenticated users can view scan history" ON public.qr_scan_history;
CREATE POLICY "Authenticated users can view scan history" ON public.qr_scan_history AS PERMISSIVE FOR SELECT TO authenticated USING ((SELECT has_any_active_role()));

-- ================= public.first_piece_approvals (3 policies) =================
DROP POLICY IF EXISTS "Coordenacao decide primeira peca" ON public.first_piece_approvals;
CREATE POLICY "Coordenacao decide primeira peca" ON public.first_piece_approvals AS PERMISSIVE FOR UPDATE TO authenticated USING ((SELECT has_role((SELECT auth.uid()), 'coordinator'::app_role)) OR (SELECT has_role((SELECT auth.uid()), 'manager'::app_role))) WITH CHECK ((SELECT has_role((SELECT auth.uid()), 'coordinator'::app_role)) OR (SELECT has_role((SELECT auth.uid()), 'manager'::app_role)));

DROP POLICY IF EXISTS "Perfis ativos leem primeira peca" ON public.first_piece_approvals;
CREATE POLICY "Perfis ativos leem primeira peca" ON public.first_piece_approvals AS PERMISSIVE FOR SELECT TO authenticated USING ((SELECT has_any_active_role()));

DROP POLICY IF EXISTS "Perfis ativos registram primeira peca" ON public.first_piece_approvals;
CREATE POLICY "Perfis ativos registram primeira peca" ON public.first_piece_approvals AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((SELECT has_any_active_role()) AND (registrado_por = (SELECT auth.uid())) AND (status = 'pendente'::text));

-- ================= public.technical_message_feedback (4 policies) =================
DROP POLICY IF EXISTS "Usuario atualiza o proprio feedback" ON public.technical_message_feedback;
CREATE POLICY "Usuario atualiza o proprio feedback" ON public.technical_message_feedback AS PERMISSIVE FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Usuario grava o proprio feedback" ON public.technical_message_feedback;
CREATE POLICY "Usuario grava o proprio feedback" ON public.technical_message_feedback AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Usuario remove o proprio feedback" ON public.technical_message_feedback;
CREATE POLICY "Usuario remove o proprio feedback" ON public.technical_message_feedback AS PERMISSIVE FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Usuario ve o proprio feedback" ON public.technical_message_feedback;
CREATE POLICY "Usuario ve o proprio feedback" ON public.technical_message_feedback AS PERMISSIVE FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- ================= public.technical_sheet_checklist_progress (2 policies) =================
DROP POLICY IF EXISTS "Gravar o proprio progresso do checklist" ON public.technical_sheet_checklist_progress;
CREATE POLICY "Gravar o proprio progresso do checklist" ON public.technical_sheet_checklist_progress AS PERMISSIVE FOR ALL TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Ver progresso do checklist" ON public.technical_sheet_checklist_progress;
CREATE POLICY "Ver progresso do checklist" ON public.technical_sheet_checklist_progress AS PERMISSIVE FOR SELECT TO authenticated USING ((user_id = (SELECT auth.uid())) OR (SELECT has_role((SELECT auth.uid()), 'admin'::app_role)) OR (SELECT has_role((SELECT auth.uid()), 'manager'::app_role)) OR (SELECT has_role((SELECT auth.uid()), 'coordinator'::app_role)));
