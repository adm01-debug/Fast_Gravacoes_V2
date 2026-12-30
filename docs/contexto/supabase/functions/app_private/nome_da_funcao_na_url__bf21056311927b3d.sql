CREATE OR REPLACE FUNCTION app_private.nome_da_funcao_na_url(p_entrada text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
  with extraido as (
    select coalesce(
             substring(coalesce(p_entrada, '') from 'https?://[^''"[:space:])]+'),
             coalesce(p_entrada, '')
           ) as v_url
  ),
  limpo as (
    select trim(trailing '/' from split_part(v_url, '?', 1)) as v_caminho from extraido
  )
  select nullif(split_part(v_caminho, '/', array_length(string_to_array(trim(both '/' from v_caminho), '/'), 1)), '')
    from limpo
$function$
