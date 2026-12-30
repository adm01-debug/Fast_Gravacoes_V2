-- Etapa 022 — Recuperar o acesso as evidencias ja gravadas com link expirado.
--
-- A etapa 021 passou a gravar o caminho do objeto (`<uid>/...`) no lugar da URL
-- assinada. Os registros anteriores continuam com a URL assinada, cujo caminho
-- esta embutido no proprio texto: `/storage/v1/object/sign/<balde>/<caminho>?token=`.
-- Esta migration troca a URL pelo caminho nas colunas de evidencia, para que a
-- tela gere uma assinatura nova. Nenhuma coluna e removida e nada e apagado:
-- o caminho recuperado aponta para o mesmo objeto do storage. O valor gravado
-- passa a ser `<balde>/<caminho>`, no mesmo formato que `parseStoredFileRef`
-- (`src/lib/storage.ts`) le de uma URL assinada, entao a exibicao resolve os
-- dois formatos.
--
-- Idempotente: so toca linhas cujo texto casa com o padrao `/object/sign/`.
-- Valor que nao e URL assinada (caminho ja normalizado, URL externa, link de
-- outro formato) fica intocado, como pede o plano.

-- Funcao de apoio descartavel: fica em `pg_catalog`? Nao - usa o schema
-- privado do projeto e e removida no fim desta migration.
create or replace function public._etapa022_evidence_path(value text)
returns text
language sql
immutable
as $$
  select case
    when value is null then null
    when value !~ '/storage/v1/object/sign/' then null
    else nullif(split_part(split_part(value, '/storage/v1/object/sign/', 2), '?', 1), '')
  end
$$;

-- technical_documents.file_url
update public.technical_documents
   set file_url = public._etapa022_evidence_path(file_url)
 where public._etapa022_evidence_path(file_url) is not null;

-- document_versions.file_url
update public.document_versions
   set file_url = public._etapa022_evidence_path(file_url)
 where public._etapa022_evidence_path(file_url) is not null;

-- maintenance_item_responses.photo_url
update public.maintenance_item_responses
   set photo_url = public._etapa022_evidence_path(photo_url)
 where public._etapa022_evidence_path(photo_url) is not null;

-- packaging_defects.photo_url
update public.packaging_defects
   set photo_url = public._etapa022_evidence_path(photo_url)
 where public._etapa022_evidence_path(photo_url) is not null;

-- jobs.production_photos (text[])
update public.jobs
   set production_photos = (
         select array_agg(coalesce(public._etapa022_evidence_path(p), p) order by ord)
           from unnest(production_photos) with ordinality as t(p, ord)
       )
 where exists (
         select 1 from unnest(production_photos) as p
          where public._etapa022_evidence_path(p) is not null
       );

-- lot_quality_inspections.photos (text[])
update public.lot_quality_inspections
   set photos = (
         select array_agg(coalesce(public._etapa022_evidence_path(p), p) order by ord)
           from unnest(photos) with ordinality as t(p, ord)
       )
 where exists (
         select 1 from unnest(photos) as p
          where public._etapa022_evidence_path(p) is not null
       );

-- maintenance_records.photos (text[])
update public.maintenance_records
   set photos = (
         select array_agg(coalesce(public._etapa022_evidence_path(p), p) order by ord)
           from unnest(photos) with ordinality as t(p, ord)
       )
 where exists (
         select 1 from unnest(photos) as p
          where public._etapa022_evidence_path(p) is not null
       );

-- tpm_execution_alerts.evidence_urls (text[])
update public.tpm_execution_alerts
   set evidence_urls = (
         select array_agg(coalesce(public._etapa022_evidence_path(p), p) order by ord)
           from unnest(evidence_urls) with ordinality as t(p, ord)
       )
 where exists (
         select 1 from unnest(evidence_urls) as p
          where public._etapa022_evidence_path(p) is not null
       );

-- A funcao de apoio existiu so para esta migration.
drop function if exists public._etapa022_evidence_path(text);
