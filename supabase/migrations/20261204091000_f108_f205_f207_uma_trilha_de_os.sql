-- Etapa 108 (fecha 205, 206 e 207) -- as quatro trilhas de auditoria da OS viram uma.
--
-- No banco real `public.jobs` tinha quatro gatilhos AFTER para o mesmo evento:
--   audit_jobs                 -> audit_trigger_func   -> audit_log (generico, 205 tabelas)
--   tr_audit_job_changes       -> audit_job_changes    -> job_status_audit  (lida pelo KPIAlertsTab)
--   tr_audit_job_status        -> audit_job_status_change -> job_status_history
--   trigger_log_job_status_change -> log_job_status_change -> notifications (push para admins)
-- Tres deles gravavam o MESMO antes/depois do status em tabelas diferentes, com
-- tres regras de comparacao diferentes. O efeito pratico: historico divergente
-- entre as telas, custo triplo por UPDATE em jobs (a tabela mais movimentada do
-- sistema) e nenhum lugar confiavel para responder "quem mudou o que".
--
-- Decisao (consolidacao, sem perder dado):
--   * `audit_log` (audit_trigger_func) fica: e a trilha completa (todas as
--     colunas, hash encadeado) e alimenta a auditoria geral do sistema.
--   * `job_status_history` fica: e o historico de status com regra propria
--     (inclui transicao nula -> status na criacao).
--   * `notifications` (trigger_log_job_status_change) fica: NAO e auditoria, e
--     o aviso em tempo real para admin/gerente. Descontinuar quebraria aviso.
--   * `job_status_audit` / `tr_audit_job_changes` (205) SAI: e exatamente o que
--     `job_status_history` ja guarda. As linhas existentes sao preservadas na
--     propria tabela (nao apagamos historico) e a tabela passa a ser somente
--     leitura (revogado INSERT/UPDATE/DELETE do app).
--   * (206) `trigger_log_job_status_change` NAO e descontinuado: ver acima.
--   * (207) `audit_jobs` NAO e descontinuado: e a unica trilha completa.
--
-- A tela que mostrava `job_status_audit` (KPIAlertsTab) passa a ler
-- `job_status_history` -- ver mudanca em src/features/admin/hooks/useDetailedAuditTrail.ts.
--
-- Prova em PG16 (ver rodape): o UPDATE de jobs deixa de gravar em job_status_audit,
-- continua gravando em job_status_history e audit_log, e a contagem de gatilhos de
-- auditoria em jobs cai de 4 para 3 sem perder a informacao.

DO $mig$
BEGIN
  IF to_regclass('public.jobs') IS NULL THEN
    RAISE NOTICE 'public.jobs ausente: etapa 108 nao aplicavel neste ambiente';
    RETURN;
  END IF;

  -- 205: o gatilho redundante sai (a funcao fica no banco, sem uso, para nao
  -- quebrar nada que a cite nominalmente; nada mais a chama).
  DROP TRIGGER IF EXISTS tr_audit_job_changes ON public.jobs;

  -- A tabela deixa de receber escrita de aplicacao: historico antigo preservado.
  IF to_regclass('public.job_status_audit') IS NOT NULL THEN
    REVOKE INSERT, UPDATE, DELETE ON public.job_status_audit FROM anon, authenticated;
    GRANT SELECT ON public.job_status_audit TO authenticated;
    COMMENT ON TABLE public.job_status_audit IS
      'Etapa 108: trilha DESCONTINUADA (somente leitura). O historico vivo de status e public.job_status_history; audit_log guarda a trilha completa. Linhas antigas preservadas.';
  END IF;

  COMMENT ON TRIGGER trigger_log_job_status_change ON public.jobs IS
    'Etapa 206: mantido -- nao e auditoria, e o aviso em tempo real aos admins/gerentes.';
  COMMENT ON TRIGGER audit_jobs ON public.jobs IS
    'Etapa 207: mantido -- trilha completa em public.audit_log (hash encadeado).';
END;
$mig$;

-- ---------------------------------------------------------------------------
-- PROVA (Postgres 16 descartavel):
--   ANTES:  UPDATE em jobs grava em job_status_audit, job_status_history e audit_log.
--   DEPOIS: UPDATE em jobs NAO grava em job_status_audit; job_status_history e
--           audit_log seguem registrando; `authenticated` nao consegue INSERT em
--           job_status_audit; reexecucao sem erro.
-- ---------------------------------------------------------------------------