-- A.20.41 (BD-13): o bloqueio de escrita em audit_log era PERMISSIVE e, portanto, anulado
-- pela policy "Staff grava audit_log" (policies permissivas são unidas por OR). Como
-- RESTRICTIVE ela passa a ser combinada por AND com as demais: nenhum papel de cliente
-- escreve audit_log direto; triggers/funções SECURITY DEFINER seguem gravando porque o
-- dono da tabela não passa por RLS.
DROP POLICY IF EXISTS "Deny all changes to audit logs" ON public.audit_log;
CREATE POLICY "Deny all changes to audit logs"
  ON public.audit_log
  AS RESTRICTIVE
  FOR ALL
  TO public
  USING (false)
  WITH CHECK (false);