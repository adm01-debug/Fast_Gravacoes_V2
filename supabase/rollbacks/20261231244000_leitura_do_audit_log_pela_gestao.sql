-- VOLTA de 20261231244000_leitura_do_audit_log_pela_gestao.sql
--
-- Aquela migration trocou a restritiva unica ("Deny all changes", FOR ALL) por tres
-- por comando de escrita, para a leitura da gestao voltar a funcionar. A volta
-- refaz o estado de producao hoje: restritiva unica FOR ALL + permissiva
-- "Staff grava audit_log". Medido em 31/12/2026, as duas convivem la; a restritiva
-- e que fecha a escrita.
--
-- Cuidado conhecido desta volta: RESTRICTIVE FOR ALL inclui SELECT, entao as telas
-- de auditoria abrem vazias de novo (e o defeito que a 20261231244000 corrige).

BEGIN;
SET LOCAL lock_timeout = '5s';

DROP POLICY IF EXISTS "Deny inserts to audit logs" ON public.audit_log;
DROP POLICY IF EXISTS "Deny updates to audit logs" ON public.audit_log;
DROP POLICY IF EXISTS "Deny deletes to audit logs" ON public.audit_log;

DROP POLICY IF EXISTS "Deny all changes to audit logs" ON public.audit_log;
CREATE POLICY "Deny all changes to audit logs"
  ON public.audit_log
  AS RESTRICTIVE
  FOR ALL
  TO public
  USING (false);

DROP POLICY IF EXISTS "Staff grava audit_log" ON public.audit_log;
CREATE POLICY "Staff grava audit_log" ON public.audit_log
  FOR ALL TO authenticated
  USING ((SELECT public.is_staff())) WITH CHECK ((SELECT public.is_staff()));

COMMIT;
