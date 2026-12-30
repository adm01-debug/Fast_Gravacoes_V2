-- N10: indices das quatro FKs que o Supabase aponta como fk_without_index.
--
-- Sem indice no lado referenciante, todo DELETE ou UPDATE da linha pai faz o
-- Postgres varrer a tabela filha inteira. Sao quatro colunas de baixa
-- cardinalidade mas alta taxa de escrita (quem registrou o defeito, quem
-- marcou o item, quem criou a chave de ERP), entao a varredura aparece.

CREATE INDEX IF NOT EXISTS idx_packaging_defects_reported_by
  ON public.packaging_defects (reported_by);

CREATE INDEX IF NOT EXISTS idx_packaging_task_checklist_checked_by
  ON public.packaging_task_checklist (checked_by);

CREATE INDEX IF NOT EXISTS idx_packaging_task_checklist_item_id
  ON public.packaging_task_checklist (item_id);

CREATE INDEX IF NOT EXISTS idx_erp_api_keys_created_by
  ON public.erp_api_keys (created_by);