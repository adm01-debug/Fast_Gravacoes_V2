-- Etapa 147: o rastreio público deixa de entregar link de foto de produção.
--
-- Medido em producao (03/12/2026) na propria funcao: get_public_tracking
-- montava o retorno com `'production_photos', f.production_photos` e a chamada
-- de anonimo devolvia o campo (`"production_photos": []` num pedido real). O
-- campo guarda URLs assinadas com validade longa — um visitante que consulta
-- um pedido recebia link direto ao arquivo, valido por dias, que funciona fora
-- do sistema e pode ser repassado.
--
-- Aqui o campo sai do retorno. Status, prazo e envio continuam iguais — e o
-- que a tela publica promete. Hoje nao ha nenhuma foto gravada (0 em `jobs` e
-- 0 em `archived_jobs`), entao a mudanca nao esconde evidencia de ninguem.
--
-- Se mostrar foto ao cliente virar requisito, o caminho e a etapa 021: guardar
-- o caminho do objeto (nao a URL assinada) e gerar um link curto no momento da
-- consulta.

CREATE OR REPLACE FUNCTION public.get_public_tracking(
    p_job_id uuid DEFAULT NULL,
    p_order_number text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  WITH fonte AS (
    SELECT j.id, j.order_number, j.status, j.product, j.scheduled_date,
           j.shipment_id, NULL::jsonb AS children
    FROM public.jobs j
    UNION ALL
    SELECT a.id, a.order_number, a.status, a.product, a.scheduled_date,
           a.shipment_id, a.children
    FROM public.archived_jobs a
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', f.id,
        'order_number', f.order_number,
        'status', f.status,
        'product', f.product,
        'scheduled_date', f.scheduled_date,
        'shipment', CASE
          WHEN s.id IS NOT NULL THEN
            jsonb_build_object(
              'tracking_code', s.tracking_code,
              'status', s.status,
              'estimated_delivery', s.estimated_delivery,
              'actual_delivery', s.actual_delivery,
              'provider', CASE WHEN p.id IS NOT NULL THEN
                jsonb_build_object('name', p.name)
              ELSE NULL END
            )
          WHEN f.children -> 'shipments' -> 0 IS NOT NULL THEN
            jsonb_build_object(
              'tracking_code', f.children -> 'shipments' -> 0 ->> 'tracking_code',
              'status', f.children -> 'shipments' -> 0 ->> 'status',
              'estimated_delivery', f.children -> 'shipments' -> 0 ->> 'estimated_delivery',
              'actual_delivery', f.children -> 'shipments' -> 0 ->> 'actual_delivery',
              'provider', NULL
            )
          ELSE NULL
        END
      )
    ),
    '[]'::jsonb
  )
  FROM fonte f
  LEFT JOIN public.shipments s ON s.id = f.shipment_id
  LEFT JOIN public.shipping_providers p ON p.id = s.provider_id
  WHERE (p_job_id IS NOT NULL AND f.id = p_job_id)
     OR (p_job_id IS NULL AND p_order_number IS NOT NULL AND f.order_number = p_order_number);
$$;

REVOKE ALL ON FUNCTION public.get_public_tracking(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_tracking(uuid, text) TO anon, authenticated, service_role;
