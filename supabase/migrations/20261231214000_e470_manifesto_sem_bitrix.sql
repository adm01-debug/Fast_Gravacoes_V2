-- ============================================================================
-- E470 ? get_packaging_manifest deixa de devolver 'Consultar Bitrix24'
--
-- CAUSA: a funcao (20260802113515) devolve a constante 'Consultar Bitrix24' no
-- campo shipping_address. A integracao foi descomissionada (BX-01, BX-02), entao
-- a tela de embalagem mostrava uma instrucao que nao existe mais. O campo
-- `jobs` nao guarda endereco de entrega e nao existe tabela de clientes com
-- endereco ? nao ha de onde tirar o endereco real hoje.
--
-- CONSERTO: devolve vazio (NULL), conforme a regra da etapa "endereco real OU
-- vazio", e registra no COMMENT de onde ele deve vir quando a fonte existir.
-- O tipo de retorno e as permissoes continuam iguais.
--
-- VOLTA: supabase/rollbacks/20261231235500_e470_manifesto_volta_ao_bitrix.sql
-- ============================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';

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
        NULL::text
    FROM public.packaging_tasks t
    JOIN public.jobs j ON t.job_id = j.id
    WHERE t.id = ANY(p_task_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.get_packaging_manifest(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_packaging_manifest(uuid[]) TO authenticated;

COMMENT ON FUNCTION public.get_packaging_manifest(uuid[]) IS
  'Manifesto de embalagem. shipping_address vem NULL porque jobs nao guarda endereco e a '
  'fonte de enderecos (cadastros do Singu) ainda nao esta ligada ? E470. Nunca volte a '
  'devolver texto fixo pedindo consulta ao Bitrix24: a integracao foi descomissionada.';

COMMIT;