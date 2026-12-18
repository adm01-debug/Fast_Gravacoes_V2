-- F-150: a transferencia de local era feita em duas chamadas do cliente
-- (UPDATE em inventory_items e depois INSERT em inventory_movements). Se a
-- segunda falhasse, os itens mudavam de endereco sem nenhum registro de
-- auditoria; se o UPDATE fosse barrado por RLS em parte dos itens, o historico
-- registrava uma transferencia que nao aconteceu.
-- Agora as duas escritas acontecem na mesma transacao, na mesma transacao da
-- funcao: qualquer erro desfaz tudo.
CREATE OR REPLACE FUNCTION public.transfer_inventory_items(
    p_item_ids uuid[],
    p_from_location text,
    p_to_location text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_ator_autorizado boolean;
    v_afetados integer;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Sessao expirada. Faca login novamente.'
            USING ERRCODE = '28000';
    END IF;

    IF NOT public.has_any_active_role() THEN
        RAISE EXCEPTION 'Seu perfil nao pode transferir itens de estoque.'
            USING ERRCODE = '42501';
    END IF;

    IF p_item_ids IS NULL OR array_length(p_item_ids, 1) IS NULL THEN
        RETURN 0;
    END IF;

    IF p_to_location IS NULL OR btrim(p_to_location) = '' THEN
        RAISE EXCEPTION 'Informe o local de destino.'
            USING ERRCODE = '22023';
    END IF;

    IF p_from_location IS NOT DISTINCT FROM p_to_location THEN
        RAISE EXCEPTION 'O local de destino precisa ser diferente do local de origem.'
            USING ERRCODE = '22023';
    END IF;

    UPDATE public.inventory_items
       SET location = p_to_location,
           updated_at = now()
     WHERE id = ANY (p_item_ids)
       AND location IS DISTINCT FROM p_to_location;

    GET DIAGNOSTICS v_afetados = ROW_COUNT;

    -- Nenhum item mudou: ou ja estavam no destino, ou nao existem.
    IF v_afetados = 0 THEN
        RETURN 0;
    END IF;

    INSERT INTO public.inventory_movements (
        item_id, user_id, type, quantity, from_location, to_location, reason
    )
    SELECT item_id,
           v_user_id,
           'TRANSFER',
           0,
           coalesce(p_from_location, ''),
           p_to_location,
           format('Transferencia de %s para %s', coalesce(p_from_location, 'sem local'), p_to_location)
      FROM public.inventory_items
     WHERE id = ANY (p_item_ids)
       AND location = p_to_location;

    RETURN v_afetados;
END;
$$;

REVOKE ALL ON FUNCTION public.transfer_inventory_items(uuid[], text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.transfer_inventory_items(uuid[], text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.transfer_inventory_items(uuid[], text, text) TO authenticated;

COMMENT ON FUNCTION public.transfer_inventory_items(uuid[], text, text) IS
    'F-150: transfere itens de local de forma atomica, gravando a movimentacao TRANSFER na mesma transacao.';
