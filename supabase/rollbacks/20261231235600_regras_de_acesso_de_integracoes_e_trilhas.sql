-- Desfaz 20261231235600_regras_de_acesso_de_integracoes_e_trilhas: as regras de
-- audit_log, backup_logs, webhook_endpoints, webhook_deliveries e sync_agendamentos
-- voltam a ser as da producao de 31/12/2026.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

DROP POLICY IF EXISTS "Staff grava audit_log" ON public.audit_log;
CREATE POLICY "Staff grava audit_log" ON public.audit_log
  FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff grava backup_logs" ON public.backup_logs;
CREATE POLICY "Staff grava backup_logs" ON public.backup_logs
  FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Gestao cadastra webhooks" ON public.webhook_endpoints;
CREATE POLICY "Gestao cadastra webhooks" ON public.webhook_endpoints
  FOR INSERT TO authenticated
  WITH CHECK (public.has_any_active_role() AND criado_por = auth.uid());

DROP POLICY IF EXISTS "Gestao atualiza webhooks" ON public.webhook_endpoints;
CREATE POLICY "Gestao atualiza webhooks" ON public.webhook_endpoints
  FOR UPDATE TO authenticated
  USING (public.has_any_active_role())
  WITH CHECK (public.has_any_active_role());

DROP POLICY IF EXISTS "Gestao remove webhooks" ON public.webhook_endpoints;
CREATE POLICY "Gestao remove webhooks" ON public.webhook_endpoints
  FOR DELETE TO authenticated
  USING (public.has_any_active_role());

DROP POLICY IF EXISTS "Perfis ativos leem webhooks" ON public.webhook_endpoints;
CREATE POLICY "Perfis ativos leem webhooks" ON public.webhook_endpoints
  FOR SELECT TO authenticated
  USING (public.has_any_active_role());

DROP POLICY IF EXISTS "Staff grava webhook_deliveries" ON public.webhook_deliveries;
CREATE POLICY "Staff grava webhook_deliveries" ON public.webhook_deliveries
  FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Perfis ativos leem entregas" ON public.webhook_deliveries;
CREATE POLICY "Perfis ativos leem entregas" ON public.webhook_deliveries
  FOR SELECT TO authenticated
  USING (public.has_any_active_role());

DROP POLICY IF EXISTS "Staff grava sync_agendamentos" ON public.sync_agendamentos;
CREATE POLICY "Staff grava sync_agendamentos" ON public.sync_agendamentos
  FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Gestao apaga agenda de sync" ON public.sync_agendamentos;
CREATE POLICY "Gestao apaga agenda de sync" ON public.sync_agendamentos
  FOR DELETE TO authenticated
  USING (public.has_any_active_role());

COMMIT;
