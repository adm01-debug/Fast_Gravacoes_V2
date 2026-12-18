-- A.21: a migration g22 criou a policy "Usuario relata violacao de CSP" com
-- WITH CHECK (true) em public.csp_violation_reports. A tabela nasceu (20261001)
-- com o desenho oposto — "sem policy de INSERT: apenas service role grava" — e
-- o produtor real é a edge function `csp-report`, que insere com service_role
-- (ignora RLS). O navegador não escreve nessa tabela: useCspViolationReports só
-- faz SELECT.
--
-- Com CHECK (true) qualquer sessão autenticada forjava relatórios e poluía o
-- painel de segurança do admin (a triagem é lida por coordinator/manager/admin).
-- Removemos a policy e deixamos a guarda abaixo reprovando a própria migration
-- se alguma policy de INSERT/ALL sobrar aberta para usuário final nesta tabela.

DROP POLICY IF EXISTS "Usuario relata violacao de CSP" ON public.csp_violation_reports;

DO $$
DECLARE
  v_sobrando text;
BEGIN
  SELECT string_agg(p.policyname || ' (' || p.cmd || ')', ', ' ORDER BY p.policyname)
    INTO v_sobrando
    FROM pg_policies p
   WHERE p.schemaname = 'public'
     AND p.tablename = 'csp_violation_reports'
     AND p.cmd IN ('INSERT', 'ALL')
     AND ('authenticated' = ANY(p.roles) OR 'anon' = ANY(p.roles) OR 'public' = ANY(p.roles));

  IF v_sobrando IS NOT NULL THEN
    RAISE EXCEPTION 'csp_violation_reports ainda aceita escrita de usuario final: %', v_sobrando;
  END IF;
END $$;

COMMENT ON TABLE public.csp_violation_reports IS
    'Relatórios de violação de CSP coletados pela edge function csp-report (report-uri). Sem policy de INSERT/UPDATE/DELETE: apenas service role grava; leitura para coordinator/manager/admin.';
