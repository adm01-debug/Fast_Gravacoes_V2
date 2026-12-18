-- Plano de QA, etapas 021/022 (STO-01): guardar o caminho do objeto, nao o link
-- assinado que expira. A URL antiga continua onde esta (e o unico ponteiro para
-- os arquivos ja enviados); o caminho ganha coluna propria.
--
-- Medido em producao em 27/11/2026: storage.objects = 0 linhas e nenhuma destas
-- tabelas guarda URL de storage, entao o resgate nao reescreve nada hoje; ele
-- existe para nao deixar registro com link expirado quando houver.

ALTER TABLE public.maintenance_item_responses
  ADD COLUMN IF NOT EXISTS photo_path text;
ALTER TABLE public.packaging_defects
  ADD COLUMN IF NOT EXISTS photo_path text;
ALTER TABLE public.technical_documents
  ADD COLUMN IF NOT EXISTS file_path text;
ALTER TABLE public.document_versions
  ADD COLUMN IF NOT EXISTS file_path text;

COMMENT ON COLUMN public.maintenance_item_responses.photo_path IS
  'Caminho no balde tpm-evidences (<uid>/...). photo_url guarda o link legado.';
COMMENT ON COLUMN public.packaging_defects.photo_path IS
  'Caminho no balde production-photos (<uid>/...). photo_url guarda o link legado.';
COMMENT ON COLUMN public.technical_documents.file_path IS
  'Caminho no balde technical-documents (<uid>/...). file_url guarda o link legado.';
COMMENT ON COLUMN public.document_versions.file_path IS
  'Caminho no balde technical-documents (<uid>/...). file_url guarda o link legado.';

-- Caminho = o que vem depois de `/object/sign/<bucket>/`, sem a cadeia `?token=`.
CREATE OR REPLACE FUNCTION app_private.storage_path_from_url(p_url text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = pg_catalog
AS $fn$
  SELECT NULLIF(
           CASE
             WHEN p_url IS NULL OR p_url NOT LIKE '%/object/sign/%' THEN NULL
             ELSE substr(
               split_part(split_part(p_url, '/object/sign/', 2), '?', 1),
               length(split_part(split_part(p_url, '/object/sign/', 2), '/', 1)) + 2
             )
           END,
           ''
         );
$fn$;

COMMENT ON FUNCTION app_private.storage_path_from_url(text) IS
  'Extrai <uid>/<caminho> de uma URL assinada do Storage; NULL quando nao casa.';

REVOKE ALL ON FUNCTION app_private.storage_path_from_url(text) FROM PUBLIC;

-- Resgate conservador: so linhas que casam o padrao e ainda sem caminho.
UPDATE public.maintenance_item_responses
   SET photo_path = app_private.storage_path_from_url(photo_url)
 WHERE photo_path IS NULL
   AND photo_url LIKE '%/object/sign/%';

UPDATE public.packaging_defects
   SET photo_path = app_private.storage_path_from_url(photo_url)
 WHERE photo_path IS NULL
   AND photo_url LIKE '%/object/sign/%';

UPDATE public.technical_documents
   SET file_path = app_private.storage_path_from_url(file_url)
 WHERE file_path IS NULL
   AND file_url LIKE '%/object/sign/%';

UPDATE public.document_versions
   SET file_path = app_private.storage_path_from_url(file_url)
 WHERE file_path IS NULL
   AND file_url LIKE '%/object/sign/%';