-- ============================================================================
-- A.4.99 / A.4.100 — `public.tpm_executions` morre.
--
-- Diagnóstico (não é "parece não usado", é demonstrado):
--   1. Nenhuma migration faz INSERT/UPDATE nela — `grep -rl "INTO ... tpm_executions"`
--      em supabase/migrations/ não acha nada.
--   2. Nenhum código do app a lê ou escreve: a única menção em src/ é um
--      comentário em `TPMParameterAlerts.tsx:39` dizendo que grava
--      `maintenance_records.id`, nunca `tpm_executions.id`.
--   3. A própria `20261001143400_realign_tpm_execution_fks.sql` registra:
--      "o fluxo 'concluir manutenção' não cria linha em tpm_executions".
--      A tabela nasceu no histórico versionado e nunca foi alimentada.
--   4. O último leitor em código era o fallback legado de
--      `send-loss-risk-alert` — removido no mesmo commit deste arquivo
--      (A.4.100), depois de confirmar que a única FK de
--      `tpm_execution_alerts` é `maintenance_records` (validada).
--
-- Guarda de dado: se em produção houver UMA linha, esta migration ABORTA e
-- não apaga nada (o `supabase db push` fica vermelho e alguém investiga).
-- 0 linhas é o esperado (stats.md) e é confirmado antes do DROP.
--
-- Rollback: a definição original está em
--   20260508144556_5e04c24b-3397-49b5-b426-90a6b75f6450.sql (CREATE TABLE).
--   `CREATE TABLE` + recriar as 6 policies basta; não há dado a restaurar.
--
-- Idempotente: `IF EXISTS` em tudo.
-- ============================================================================

DO $$
DECLARE
  v_n bigint;
BEGIN
  IF to_regclass('public.tpm_executions') IS NULL THEN
    RAISE NOTICE 'tpm_executions ja nao existe: nada a fazer (A.4.99).';
    RETURN;
  END IF;

  EXECUTE 'SELECT count(*) FROM public.tpm_executions' INTO v_n;

  IF v_n > 0 THEN
    RAISE EXCEPTION
      'A.4.99 abortado: tpm_executions tem % linha(s). Nenhum codigo escreve nela, entao isso e dado historico a preservar. Investigue antes de aposentar.',
      v_n;
  END IF;
END $$;

REVOKE ALL ON TABLE public.tpm_executions FROM PUBLIC, anon, authenticated, service_role;

DROP POLICY IF EXISTS "Staff le tpm_executions"                  ON public.tpm_executions;
DROP POLICY IF EXISTS "Staff grava tpm_executions"               ON public.tpm_executions;
DROP POLICY IF EXISTS "Active roles can view tpm executions"     ON public.tpm_executions;
DROP POLICY IF EXISTS "Elevated can delete tpm executions"       ON public.tpm_executions;
DROP POLICY IF EXISTS "Technician or elevated can update tpm executions" ON public.tpm_executions;
DROP POLICY IF EXISTS "Technicians can insert own tpm executions"        ON public.tpm_executions;

DROP TRIGGER IF EXISTS set_tpm_executions_updated_at ON public.tpm_executions;
DROP TABLE IF EXISTS public.tpm_executions;

-- Verificacao: SELECT to_regclass('public.tpm_executions');  -- esperado: NULL
