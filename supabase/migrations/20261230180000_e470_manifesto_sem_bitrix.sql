-- E470: tirar o Bitrix24. O manifesto de carga devolvia o texto
-- 'Consultar Bitrix24' na coluna de endereco de entrega (linha 40 do
-- 20260802113432 e linha 81 do 20260802113515). Esse texto nao e endereco:
-- sai no manifesto impresso como se fosse instrucao ao operador, e o
-- endereco real nunca chegou por aqui.
--
-- O banco nao guarda endereco de entrega (conferido em producao: nenhuma
-- coluna de endereco/CEP/cidade em jobs, clients, companies, packaging_tasks
-- ou shipping). Entao a funcao passa a devolver NULL em vez de um texto
-- inventado. A tela ja trata a ausencia (PackagingDashboard: catch e aviso
-- "Endereco de entrega indisponivel"). A assinatura nao muda, entao os
-- chamadores e os tipos gerados continuam validos.

CREATE OR REPLACE FUNCTION public.get_packaging_manifest(p_task_ids uuid[])
RETURNS TABLE(
    order_number text,
    client_name text,
    package_type text,
    packages_count integer,
    total_weight numeric,
    shipping_address text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    RETURN QUERY
    SELECT
        j.order_number,
        j.client,
        t.package_type,
        t.packages_count,
        t.total_weight_kg,
        NULL::text -- E470: sem endereco real no banco; nunca texto de instrucao
    FROM public.packaging_tasks t
    JOIN public.jobs j ON t.job_id = j.id
    WHERE t.id = ANY(p_task_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.get_packaging_manifest(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_packaging_manifest(uuid[]) TO authenticated;
