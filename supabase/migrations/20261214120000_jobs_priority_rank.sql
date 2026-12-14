-- Etapa 180 (docs/qa/04-PLANO.md): a Fila de Pendencias passa a paginar no
-- servidor com `usePaginatedJobs`. A fila ordena por prioridade por padrao,
-- mas `priority` e' texto e o PostgREST so ordena por coluna: a ordem
-- alfabetica (high, low, medium, urgent) nao e' a do negocio. Esta coluna
-- calculada guarda a ordem certa (0 = urgente) para o ORDER BY no servidor.
--
-- GENERATED ... STORED: o banco preenche sozinho em todo INSERT/UPDATE; nenhum
-- gravador precisa mudar. `archive_jobs()` copia por nome de coluna
-- (jsonb_populate_record em archived_jobs), entao a coluna nova e' ignorada la.
-- Forward-only e idempotente.

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS priority_rank smallint
  GENERATED ALWAYS AS (
    CASE priority
      WHEN 'urgent' THEN 0
      WHEN 'high' THEN 1
      WHEN 'medium' THEN 2
      WHEN 'low' THEN 3
      ELSE 4
    END
  ) STORED;

COMMENT ON COLUMN public.jobs.priority_rank IS
  'Ordem de negocio da prioridade (0 urgente .. 3 baixa, 4 sem valor). Calculada; usada para ordenar a fila paginada.';

-- A fila filtra por status e ordena por prioridade e data de criacao.
CREATE INDEX IF NOT EXISTS idx_jobs_status_priority_rank
  ON public.jobs (status, priority_rank, created_at);
