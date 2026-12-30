-- ---------------------------------------------------------------------------
-- Etapa 023 (D10) - upload de Word era recusado pelo balde.
--
-- A tela (`src/components/documents/DocumentUploadModal.tsx:114`) oferece
-- `.pdf,.doc,.docx,.png,.jpg,.jpeg`. A migration 20261129260000 (etapa 023)
-- incluiu os dois tipos de Word em `technical-documents`. Depois disso, a
-- 20261130091000_limites_dos_baldes_de_arquivo.sql reescreveu a mesma coluna
-- SEM os tipos de Word — e como ela roda depois, apagou a permissao.
-- Resultado em producao: o usuario escolhe um .docx, a tela aceita e o
-- storage recusa.
--
-- Corrige na origem do conflito (a lista completa, com Word) em vez de
-- editar a migration ja aplicada. Nenhum arquivo existente e afetado:
-- `allowed_mime_types` so vale para envios novos.
-- ---------------------------------------------------------------------------

DO $etapa023$
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN
    RAISE NOTICE 'etapa 023: storage.buckets nao existe, pulando';
    RETURN;
  END IF;

  UPDATE storage.buckets
     SET allowed_mime_types = ARRAY[
           'image/jpeg',
           'image/png',
           'image/webp',
           'image/heic',
           'image/heif',
           'application/pdf',
           'application/msword',
           'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
         ]
   WHERE id = 'technical-documents';
END
$etapa023$;
