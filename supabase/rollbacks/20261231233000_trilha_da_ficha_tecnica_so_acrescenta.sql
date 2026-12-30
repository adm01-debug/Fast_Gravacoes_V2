-- Volta da 20261231233000. Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Repoe a politica, as permissoes e o gatilho como estavam em 27/12/2026.
DROP TRIGGER IF EXISTS technical_sheet_audit_logs_so_acrescenta ON public.technical_sheet_audit_logs;
DROP FUNCTION IF EXISTS public.trilha_so_acrescenta();
DROP POLICY IF EXISTS "Staff insere technical_sheet_audit_logs" ON public.technical_sheet_audit_logs;
DROP POLICY IF EXISTS "Staff grava technical_sheet_audit_logs" ON public.technical_sheet_audit_logs;
CREATE POLICY "Staff grava technical_sheet_audit_logs"
  ON public.technical_sheet_audit_logs
  FOR ALL TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());
GRANT UPDATE, DELETE ON public.technical_sheet_audit_logs TO authenticated;
