CREATE OR REPLACE FUNCTION app_private.storage_path_from_url(p_url text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $function$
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
$function$
