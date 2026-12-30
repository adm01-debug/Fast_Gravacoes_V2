-- Etapa 021/022 (STO-01) — resgate do caminho na URL assinada gravada por engano.
--
-- `20261129250000_etapa022_normalizar_evidencias.sql` trocou a URL assinada pelo
-- caminho do objeto nas colunas de evidencia. O que a etapa 022 nao cobriu foi o
-- caso gravado por codigo de versao intermediaria: em vez de `<uid>/<caminho>`,
-- algumas linhas receberam `<balde>/<caminho>` (o prefixo do balde veio junto),
-- e `parseStoredFileRef` (`src/lib/storage.ts`) resolve isso como caminho dentro
-- do balde — o objeto nao existe em `balde/<uid>/...` e a evidencia nao abre.
--
-- Esta migration refaz o resgate a partir do proprio texto gravado:
--   * `<balde>/<caminho>`, quando o primeiro segmento e um dos baldes conhecidos
--     e o segundo parece `<uid>` (uuid) -> tira o prefixo do balde;
--   * qualquer outro formato (caminho correto, URL externa, texto livre) fica
--     intocado. URL assinada que ainda aparecer ja e tratada pela etapa 022.
--
-- Idempotente: a condicao exige o prefixo do balde, que some depois da primeira
-- rodada. Nenhuma linha e apagada e nenhuma coluna e removida.

create or replace function public._resgate_caminho_evidencia(p_value text, p_bucket text)
returns text
language sql
immutable
as $$
  select case
    when p_value is null then null
    when p_value ~ ('^' || p_bucket ||
                    '/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/')
      then substr(p_value, length(p_bucket) + 2)
    else null
  end
$$;

comment on function public._resgate_caminho_evidencia(text, text) is
  'Tira o prefixo de balde repetido de uma referencia de arquivo. NULL quando nao ha o que corrigir.';

-- technical_documents.file_url
update public.technical_documents
   set file_url = public._resgate_caminho_evidencia(file_url, 'technical-documents')
 where public._resgate_caminho_evidencia(file_url, 'technical-documents') is not null;

-- document_versions.file_url
update public.document_versions
   set file_url = public._resgate_caminho_evidencia(file_url, 'technical-documents')
 where public._resgate_caminho_evidencia(file_url, 'technical-documents') is not null;

-- maintenance_item_responses.photo_url
update public.maintenance_item_responses
   set photo_url = public._resgate_caminho_evidencia(photo_url, 'tpm-evidences')
 where public._resgate_caminho_evidencia(photo_url, 'tpm-evidences') is not null;

-- packaging_defects.photo_url
update public.packaging_defects
   set photo_url = public._resgate_caminho_evidencia(photo_url, 'production-photos')
 where public._resgate_caminho_evidencia(photo_url, 'production-photos') is not null;

-- jobs.production_photos (text[])
update public.jobs
   set production_photos = (
         select array_agg(coalesce(public._resgate_caminho_evidencia(p, 'production-photos'), p) order by ord)
           from unnest(production_photos) with ordinality as t(p, ord)
       )
 where exists (
         select 1 from unnest(production_photos) as p
          where public._resgate_caminho_evidencia(p, 'production-photos') is not null
       );

-- lot_quality_inspections.photos (text[])
update public.lot_quality_inspections
   set photos = (
         select array_agg(coalesce(public._resgate_caminho_evidencia(p, 'production-photos'), p) order by ord)
           from unnest(photos) with ordinality as t(p, ord)
       )
 where exists (
         select 1 from unnest(photos) as p
          where public._resgate_caminho_evidencia(p, 'production-photos') is not null
       );

-- maintenance_records.photos (text[])
update public.maintenance_records
   set photos = (
         select array_agg(coalesce(public._resgate_caminho_evidencia(p, 'tpm-evidences'), p) order by ord)
           from unnest(photos) with ordinality as t(p, ord)
       )
 where exists (
         select 1 from unnest(photos) as p
          where public._resgate_caminho_evidencia(p, 'tpm-evidences') is not null
       );

-- tpm_execution_alerts.evidence_urls (text[])
update public.tpm_execution_alerts
   set evidence_urls = (
         select array_agg(coalesce(public._resgate_caminho_evidencia(p, 'tpm-evidences'), p) order by ord)
           from unnest(evidence_urls) with ordinality as t(p, ord)
       )
 where exists (
         select 1 from unnest(evidence_urls) as p
          where public._resgate_caminho_evidencia(p, 'tpm-evidences') is not null
       );

-- A funcao de apoio existe so para esta migration.
drop function if exists public._resgate_caminho_evidencia(text, text);
