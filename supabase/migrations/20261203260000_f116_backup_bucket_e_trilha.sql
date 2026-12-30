-- Etapa 116 — a rotina de backup própria (`supabase/functions/backup-scheduler`)
-- nunca funcionou por três motivos encadeados: a chave `BACKUP_API_KEY` nunca
-- foi provisionada (todo chamado morria em 401 antes de fazer qualquer coisa),
-- o bucket `storage.buckets` onde ela sobe os JSONs não existia, e o resumo
-- gravado em `backup_logs` não registrava caminho nem tabela truncada — não
-- dava para auditar o que foi salvo.
--
-- O backup que o negócio usa de verdade continua sendo o do repositório
-- (`.github/workflows/db-backup.yml`: `supabase db dump` diário + restore
-- drill em toda execução). Esta função é a cópia de dados de negócio por
-- tabela dentro do próprio Supabase, complementar — não substitui o dump, que
-- é o único que cobre schema/funções/grants.
--
-- Efeito de custo: 5 tabelas pequenas (`jobs` 751 linhas/664 kB, `profiles`,
-- `machines`, `quality_checks`, `maintenance_logs`), teto de 100k linhas por
-- tabela no código. `error_logs` NÃO entra (1,3 GB dos 1,4 GB do banco, log
-- descartável). Retenção pelo job de cron (etapa 063), não por esta migration.

-- 1. Bucket privado, só JSON, 50 MB por arquivo (o teto real é o cap de linhas
--    do código; 50 MB é margem para a maior tabela crescer).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('backups', 'backups', false, 52428800, ARRAY['application/json'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Trilha de auditoria do que foi salvo. Colunas novas são nulas para não
--    quebrar as linhas (e a policy de leitura) que já existem.
ALTER TABLE public.backup_logs
  ADD COLUMN IF NOT EXISTS storage_path text,
  ADD COLUMN IF NOT EXISTS row_counts jsonb,
  ADD COLUMN IF NOT EXISTS truncated_tables text[];

COMMENT ON COLUMN public.backup_logs.storage_path IS
  'Prefixo no bucket backups onde os arquivos <tabela>.json desta execução estão (etapa 116).';
COMMENT ON COLUMN public.backup_logs.truncated_tables IS
  'Tabelas que bateram o teto de páginas da função — backup incompleto para elas (etapa 116).';
