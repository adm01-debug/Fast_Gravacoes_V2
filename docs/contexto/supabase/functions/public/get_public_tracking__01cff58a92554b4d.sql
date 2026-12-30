CREATE OR REPLACE FUNCTION public.get_public_tracking(p_job_id uuid DEFAULT NULL::uuid, p_order_number text DEFAULT NULL::text, p_confirmacao text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_numero  text := nullif(btrim(coalesce(p_order_number, '')), '');
  v_conf    text := lower(regexp_replace(coalesce(p_confirmacao, ''), '[^a-zA-Z0-9]', '', 'g'));
  v_result  jsonb;
BEGIN
  -- O rastreio roda como `authenticated` mesmo quando quem chama é `anon`:
  -- assim o insert de telemetria não esbarra em transação somente-leitura e a
  -- leitura de `jobs` não depende da policy do papel público. O acesso externo
  -- é aberto por EXECUTE (ver o fim do arquivo). O IP do visitante também não
  -- é passado: o gateway do Supabase não repassa cabeçalho de IP para a
  -- função, então um argumento p_ip sempre chegaria nulo e o contador de
  -- limite cairia todo em um mesmo balde. O limite por IP que funciona de fato
  -- é o de borda, declarado no RUNBOOK.
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);

  -- Toda consulta fica registrada em rate_limit_logs (trilha de auditoria do
  -- rastreio). A contagem de limite é feita aqui, e não via
  -- rate_limit_check_and_record: aquela função usa `ip_address` como chave e,
  -- nessa chamada, o IP chega nulo — o que faria o tráfego do rastreio rivalizar
  -- com todo outro consumidor que cai no mesmo balde 0.0.0.0.

  PERFORM pg_advisory_xact_lock(hashtext('public_tracking|rate'));

  IF (
    SELECT count(*) FROM public.rate_limit_logs
     WHERE endpoint = 'public_tracking'
       AND created_at >= now() - interval '10 minutes'
  ) >= 60 THEN
    RETURN jsonb_build_object('error', true, 'motivo', 'limite_excedido');
  END IF;

  INSERT INTO public.rate_limit_logs (endpoint, ip_address, request_count)
  VALUES ('public_tracking', '0.0.0.0'::inet, 1);

  IF v_numero IS NULL OR v_conf = '' THEN
    RETURN '[]'::jsonb;
  END IF;

  WITH fonte AS (
    SELECT j.id, j.order_number, j.status, j.product, j.scheduled_date,
           j.shipment_id, NULL::jsonb AS children
    FROM public.jobs j
    WHERE j.order_number = v_numero
    UNION ALL
    SELECT a.id, a.order_number, a.status, a.product, a.scheduled_date,
           a.shipment_id, a.children
    FROM public.archived_jobs a
    WHERE a.order_number = v_numero
  ),
  filtrado AS (
    SELECT f.*
    FROM fonte f
    LEFT JOIN public.shipments s ON s.id = f.shipment_id
    WHERE
      -- Caminho principal: numero do pedido + 4 ultimas posicoes do id (o `j`
      -- que a etiqueta/QR ja carrega). Bate o id inteiro quando vem no link.
      (
        length(v_conf) = 4
        AND right(replace(f.id::text, '-', ''), 4) = v_conf
        AND (p_job_id IS NULL OR f.id = p_job_id)
      )
      -- Alternativa: codigo de rastreio da transportadora, se o pedido tiver um.
      OR (
        length(v_conf) >= 8
        AND s.tracking_code IS NOT NULL
        AND lower(regexp_replace(s.tracking_code, '[^a-zA-Z0-9]', '', 'g')) = v_conf
      )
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
  INTO v_result
  FROM filtrado f
  LEFT JOIN public.shipments s ON s.id = f.shipment_id
  LEFT JOIN public.shipping_providers p ON p.id = s.provider_id;

  RETURN v_result;
END;
$function$
