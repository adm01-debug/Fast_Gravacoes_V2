-- Trilha da ficha tecnica (`technical_sheet_audit_logs`): a equipe le e acrescenta;
-- ninguem altera nem apaga. Mesmo tratamento que `audit_log` ja tem.
--
-- Causa: "Staff grava technical_sheet_audit_logs" era FOR ALL, entao coordenador,
-- gerente e administrador tambem podiam alterar e apagar o proprio rastro.
-- Rodar de novo da o mesmo resultado. Volta: supabase/rollbacks/, mesmo nome.

DROP POLICY IF EXISTS "Staff grava technical_sheet_audit_logs" ON public.technical_sheet_audit_logs;
DROP POLICY IF EXISTS "Staff insere technical_sheet_audit_logs" ON public.technical_sheet_audit_logs;

-- O autor do registro e quem esta logado: trilha com autor escolhido nao prova nada.
CREATE POLICY "Staff insere technical_sheet_audit_logs"
  ON public.technical_sheet_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_staff() AND user_id = (SELECT auth.uid()));

REVOKE UPDATE, DELETE, TRUNCATE ON public.technical_sheet_audit_logs FROM anon, authenticated;

-- A politica nao alcanca chave de servico, funcao do dono nem exclusao em cascata.
CREATE OR REPLACE FUNCTION public.trilha_so_acrescenta()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
BEGIN
  RAISE EXCEPTION '% so aceita registro novo: nao se altera nem se apaga (registro %)', TG_TABLE_NAME, OLD.id
    USING ERRCODE = '42501';
END;
$function$;
REVOKE ALL ON FUNCTION public.trilha_so_acrescenta() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS technical_sheet_audit_logs_so_acrescenta ON public.technical_sheet_audit_logs;
CREATE TRIGGER technical_sheet_audit_logs_so_acrescenta
  BEFORE UPDATE OR DELETE ON public.technical_sheet_audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.trilha_so_acrescenta();

-- Confere o resultado na mesma transacao: qualquer sobra desfaz tudo.
DO $$
DECLARE
  sobra text;
BEGIN
  SELECT string_agg(policyname, ', ') INTO sobra
    FROM pg_policies
   WHERE schemaname = 'public'
     AND tablename = 'technical_sheet_audit_logs'
     AND permissive = 'PERMISSIVE'
     AND cmd IN ('ALL', 'UPDATE', 'DELETE');
  IF sobra IS NOT NULL THEN
    RAISE EXCEPTION 'technical_sheet_audit_logs ainda tem politica de alteracao: %', sobra;
  END IF;
  IF has_any_column_privilege('authenticated', 'public.technical_sheet_audit_logs', 'UPDATE')
     OR has_table_privilege('authenticated', 'public.technical_sheet_audit_logs', 'DELETE') THEN
    RAISE EXCEPTION 'technical_sheet_audit_logs ainda aceita alteracao de quem esta logado';
  END IF;
END
$$;
