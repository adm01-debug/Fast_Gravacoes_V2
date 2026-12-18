-- N27 (Auditoria 05/12, secao 7): a edicao de maintenance_schedules
-- (useTPMLifecycleMutations.updateSchedule) mexe em intervalo e proxima data de
-- vencimento sem deixar rastro: a tabela nao tem coluna de autor da alteracao e
-- nenhum gatilho de auditoria. Empurrar `next_due_at` para frente esconde a
-- manutencao vencida e, hoje, nao ha como saber quem fez nem quando.
--
-- Usa a mesma trilha das outras tabelas criticas (jobs, lot_components,
-- packaging_tasks): audit_trigger_func grava em public.audit_log o antes/depois,
-- os campos alterados e o autor (auth.uid()), com hash encadeado. Sem coluna nova
-- e sem tabela nova, entao nao ha RLS a definir; audit_log ja e imutavel.
-- Forward-only e idempotente.

DROP TRIGGER IF EXISTS audit_maintenance_schedules ON public.maintenance_schedules;
CREATE TRIGGER audit_maintenance_schedules
AFTER INSERT OR UPDATE OR DELETE ON public.maintenance_schedules
FOR EACH ROW EXECUTE FUNCTION public.audit_trigger_func();
