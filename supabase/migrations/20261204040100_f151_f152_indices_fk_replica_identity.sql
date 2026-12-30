-- Etapas 151 e 152 — índices que faltam em chaves estrangeiras e identidade de
-- réplica das tabelas publicadas em tempo real.
--
-- 151 (BD-21): `lints.md` acusa `fk_without_index` em três colunas. Nenhuma
-- delas é prefixo de índice existente (indexes.md): packaging_defects tem
-- (created_at), (task), pkey e request_id; packaging_task_checklist tem
-- (packaging_task_id) e (packaging_task_id, item_id) único — a coluna `item_id`
-- não abre nenhum composto, então recebe índice próprio. As duas tabelas estão
-- vazias, a criação é instantânea.
--
-- 152 (BD-22): packaging_defects e packaging_tasks estão na publicação
-- `supabase_realtime` com `replica identity default`, então UPDATE/DELETE não
-- levam a linha antiga — a tela de acompanhamento não consegue saber de onde
-- para onde a tarefa mudou. `REPLICA IDENTITY FULL` corrige. Não se aplica a
-- error_logs nem às tabelas de telemetria, como o plano manda.
CREATE INDEX IF NOT EXISTS idx_packaging_defects_reported_by
  ON public.packaging_defects (reported_by);

CREATE INDEX IF NOT EXISTS idx_packaging_task_checklist_checked_by
  ON public.packaging_task_checklist (checked_by);

CREATE INDEX IF NOT EXISTS idx_packaging_task_checklist_item_id
  ON public.packaging_task_checklist (item_id);

DO $$
BEGIN
  IF to_regclass('public.packaging_defects') IS NOT NULL THEN
    ALTER TABLE public.packaging_defects REPLICA IDENTITY FULL;
  END IF;
  IF to_regclass('public.packaging_tasks') IS NOT NULL THEN
    ALTER TABLE public.packaging_tasks REPLICA IDENTITY FULL;
  END IF;
END $$;