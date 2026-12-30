-- Desfaz 20261231244000_leitura_do_audit_log_pela_gestao.sql.
-- Devolve a policy unica RESTRICTIVE FOR ALL exatamente como 20261214150000 (A.20.41)
-- a criou, e tira as tres por comando. Voltar aqui significa voltar a trilha ilegivel
-- para a gestao: e o estado de producao antes desta entrega, nao um estado bom.
BEGIN;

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

COMMIT;
