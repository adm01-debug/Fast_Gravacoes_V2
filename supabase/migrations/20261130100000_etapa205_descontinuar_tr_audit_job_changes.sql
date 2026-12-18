-- Etapas 205 + 108 - Descontinua o gatilho tr_audit_job_changes e consolida a
-- auditoria de OS na trilha oficial (public.audit_log).
--
-- Situacao antes: public.jobs tinha QUATRO gatilhos de auditoria habilitados:
--   * audit_jobs                 -> audit_trigger_func      -> audit_log (hash em cadeia)
--   * tr_audit_job_status        -> audit_job_status_change  -> job_status_history
--   * trigger_log_job_status_change -> log_job_status_change -> push_notifications
--   * tr_audit_job_changes       -> audit_job_changes        -> job_status_audit
--
-- Por que tr_audit_job_changes sai (e so ele neste passo):
--   * audit_jobs (audit_trigger_func) ja grava TODO UPDATE em public.jobs em
--     audit_log com old_data/new_data completos e hash encadeado. O campo
--     old_produced_quantity/new_produced_quantity/old_lost_pieces/new_lost_pieces
--     que job_status_audit guardava em colunas proprias esta inteiramente contido
--     em old_data/new_data. Portanto o gatilho era 100% redundante.
--   * tr_audit_job_status continua sendo o escritor de job_status_history
--     (consumido por useJobStatusHistory / JobTraceabilityTab) - nao e tocado.
--   * trigger_log_job_status_change so gera push para admin/manager - nao e tocado.
--
-- Nada e apagado: a funcao public.audit_job_changes() e a tabela
-- public.job_status_audit (com todo o historico ja gravado) permanecem.
-- O painel BI "Auditoria de Mudancas" (useDetailedAuditTrail) passa a ler
-- public.audit_log filtrado por entity_type='jobs', no mesmo PR.

DROP TRIGGER IF EXISTS tr_audit_job_changes ON public.jobs;

