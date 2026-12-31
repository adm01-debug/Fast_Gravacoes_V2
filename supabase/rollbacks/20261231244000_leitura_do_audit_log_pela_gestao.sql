-- Desfaz 20261231244000_leitura_do_audit_log_pela_gestao.
-- A trilha de auditoria volta a ser bloqueada por inteiro, como em 20261203160000.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

DROP POLICY IF EXISTS "Deny inserts to audit logs" ON public.audit_log;
DROP POLICY IF EXISTS "Deny updates to audit logs" ON public.audit_log;
DROP POLICY IF EXISTS "Deny deletes to audit logs" ON public.audit_log;
DROP TRIGGER IF EXISTS tr_audit_log_sem_truncate ON public.audit_log;
DROP FUNCTION IF EXISTS public.audit_log_sem_truncate();

DROP POLICY IF EXISTS "Deny all changes to audit logs" ON public.audit_log;
CREATE POLICY "Deny all changes to audit logs"
  ON public.audit_log
  AS RESTRICTIVE
  FOR ALL
  TO public
  USING (false);

COMMIT;
