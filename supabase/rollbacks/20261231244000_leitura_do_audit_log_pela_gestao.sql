-- Volta da 20261231244000: a restritiva unica "Deny all changes to audit logs"
-- (20261214150000, A.20.41) volta no lugar das tres por comando.
DROP POLICY IF EXISTS "Deny inserts to audit logs" ON public.audit_log;
DROP POLICY IF EXISTS "Deny updates to audit logs" ON public.audit_log;
DROP POLICY IF EXISTS "Deny deletes to audit logs" ON public.audit_log;
DROP POLICY IF EXISTS "Deny all changes to audit logs" ON public.audit_log;
CREATE POLICY "Deny all changes to audit logs"
  ON public.audit_log
  AS RESTRICTIVE
  FOR ALL
  TO public
  USING (false)
  WITH CHECK (false);
