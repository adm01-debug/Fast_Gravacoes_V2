-- Colunas que existem no banco de producao (e portanto nos tipos gerados em
-- src/integrations/supabase/types.ts) mas nunca foram criadas por nenhuma
-- migration versionada. Consequencia: um banco limpo (staging, DR, dev local,
-- CI) subia sem elas e o app quebrava em runtime com
-- "column ... does not exist" (PostgREST 400) nestes pontos:
--   * jobs.delay_reason / rework_reason / loss_category -> TraceabilityPage,
--     PackagingKioskPage (DelayReasonDialog), useJobReworkChain, JobInfoGrid;
--   * jobs.product_category_id -> indice idx_jobs_product_category_id (20260619);
--   * archived_jobs.* -> RPC de arquivamento copia o job inteiro por
--     jsonb_populate_record, entao coluna ausente = campo perdido no arquivo;
--   * pre_production_checklists.* -> checklist de pre-producao (EditorBasicInfo);
--   * technical_sheets.consumables -> useOEE (SELECT consumables).
--
-- Tudo IF NOT EXISTS: em producao nao altera nada; em banco limpo completa o
-- schema. Tipos conferidos em types.ts (todas as colunas sao anulaveis).

ALTER TABLE public.jobs
  ADD COLUMN IF NOT EXISTS delay_reason TEXT,
  ADD COLUMN IF NOT EXISTS rework_reason TEXT,
  ADD COLUMN IF NOT EXISTS loss_category TEXT,
  ADD COLUMN IF NOT EXISTS product_category_id UUID;

ALTER TABLE public.archived_jobs
  ADD COLUMN IF NOT EXISTS delay_reason TEXT,
  ADD COLUMN IF NOT EXISTS rework_reason TEXT,
  ADD COLUMN IF NOT EXISTS loss_category TEXT,
  ADD COLUMN IF NOT EXISTS product_category_id UUID;

ALTER TABLE public.pre_production_checklists
  ADD COLUMN IF NOT EXISTS temperature TEXT,
  ADD COLUMN IF NOT EXISTS pressure TEXT,
  ADD COLUMN IF NOT EXISTS speed TEXT,
  ADD COLUMN IF NOT EXISTS squeegee_passes TEXT,
  ADD COLUMN IF NOT EXISTS consumables_confirmed JSONB,
  ADD COLUMN IF NOT EXISTS technical_sheet_version INTEGER;

ALTER TABLE public.technical_sheets
  ADD COLUMN IF NOT EXISTS consumables JSONB;

-- Indice que 20260619153319 nao consegue criar em banco limpo porque a coluna
-- ainda nao existia naquele ponto da cadeia.
CREATE INDEX IF NOT EXISTS idx_jobs_product_category_id
  ON public.jobs (product_category_id);