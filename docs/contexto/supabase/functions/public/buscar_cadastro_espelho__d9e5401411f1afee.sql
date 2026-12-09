CREATE OR REPLACE FUNCTION public.buscar_cadastro_espelho(p_origem text, p_termo text DEFAULT NULL::text, p_limite integer DEFAULT 20)
 RETURNS TABLE(id text, nome text, documento text, papeis text[], atualizado_em timestamp with time zone)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT c.id, c.nome, c.documento, c.papeis, c.atualizado_em
    FROM public.cadastros_espelho c
   WHERE c.origem = p_origem
     AND (
       p_termo IS NULL
       OR p_termo = ''
       OR c.nome ILIKE '%' || p_termo || '%'
       OR c.documento LIKE '%' || regexp_replace(p_termo, '\D', '', 'g') || '%'
     )
   ORDER BY c.nome
   LIMIT greatest(1, least(coalesce(p_limite, 20), 100));
$function$
