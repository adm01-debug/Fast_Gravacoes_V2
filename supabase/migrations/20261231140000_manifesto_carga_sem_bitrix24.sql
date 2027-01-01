-- Manifesto de carga deixa de pedir o endereco ao Bitrix24.
-- A funcao devolvia o literal 'Consultar Bitrix24' na coluna shipping_address;
-- com o CRM proprio no ar (crm_negocios) e o Bitrix desligado, o valor saia
-- errado do ponto de vista do operador.
--
-- O endereco real de entrega e o digitado na expedicao (public.shipments.destination),
-- que ja alimenta o manifesto hoje: antes da troca ele tambem aparecia na coluna,
-- porque a unica leitura que existia era o proprio manifesto.
--
-- Regra: endereco = destination da expedicao ativa mais recente da OS; sem
-- expedicao, string vazia (a tela ja trata ausencia e gera o CSV sem a coluna
-- preenchida). Nenhuma tabela e alterada; so a funcao e redefinida.
CREATE OR REPLACE FUNCTION public.get_packaging_manifest(p_task_ids uuid[])
RETURNS TABLE (
    order_number text,
    client_name text,
    package_type text,
    packages_count integer,
    total_weight numeric,
    shipping_address text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    RETURN QUERY
    SELECT
        j.order_number,
        j.client,
        t.package_type,
        t.packages_count,
        t.total_weight_kg,
        COALESCE(
            (
                SELECT NULLIF(BTRIM(s.destination), '')
                FROM public.shipments s
                WHERE s.job_id = j.id
                  AND s.status <> 'cancelled'
                  AND NULLIF(BTRIM(s.destination), '') IS NOT NULL
                ORDER BY s.created_at DESC
                LIMIT 1
            ),
            ''
        )::text
    FROM public.packaging_tasks t
    JOIN public.jobs j ON t.job_id = j.id
    WHERE t.id = ANY(p_task_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.get_packaging_manifest(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_packaging_manifest(uuid[]) TO authenticated;