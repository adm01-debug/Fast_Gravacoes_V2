-- AT.47: criar envio era duas chamadas do cliente
-- (src/features/inventory/hooks/useLogistics.ts: INSERT em shipments e depois
-- UPDATE em jobs). Quando o UPDATE falhava, o envio existia sem vinculo no
-- job: a OS ficava sem shipment_id e sem shipping_status, e o codigo tratava
-- isso como "sucesso parcial" com um aviso pedindo conferencia manual.
-- Agora as duas escritas acontecem na mesma transacao: qualquer erro desfaz
-- tudo e nao sobra envio orfao.
CREATE OR REPLACE FUNCTION public.criar_envio(p_dados jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_envio public.shipments%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sessao expirada. Faca login novamente.'
      USING ERRCODE = '28000';
  END IF;

  -- SECURITY DEFINER passa por cima da RLS das duas tabelas, entao repete
  -- aqui a exigencia da policy "Coordinators and above can manage shipments",
  -- que e tambem a das policies de escrita de jobs.
  IF NOT (
    app_private.has_role(v_uid, 'admin'::public.app_role)
    OR app_private.has_role(v_uid, 'manager'::public.app_role)
    OR app_private.has_role(v_uid, 'coordinator'::public.app_role)
  ) THEN
    RAISE EXCEPTION 'Seu perfil nao pode criar envio.'
      USING ERRCODE = '42501';
  END IF;

  -- Lista fechada de colunas: o payload vem do cliente, entao id, created_at,
  -- updated_at e o par archived_at/archived_by nao sao aceitos daqui. Chave
  -- ausente cai no mesmo DEFAULT que a tabela declara.
  INSERT INTO public.shipments (
    job_id, provider_id, tracking_code, status, origin, destination,
    estimated_delivery, actual_delivery, notes,
    freight_cost, insurance_cost, tax_cost, cost_currency
  )
  SELECT
    d.job_id, d.provider_id, d.tracking_code, COALESCE(d.status, 'pending'),
    d.origin, d.destination, d.estimated_delivery, d.actual_delivery, d.notes,
    COALESCE(d.freight_cost, 0), COALESCE(d.insurance_cost, 0),
    COALESCE(d.tax_cost, 0), COALESCE(d.cost_currency, 'BRL')
  FROM jsonb_populate_record(NULL::public.shipments, COALESCE(p_dados, '{}'::jsonb)) AS d
  RETURNING * INTO v_envio;

  IF v_envio.job_id IS NOT NULL THEN
    UPDATE public.jobs
       SET shipment_id = v_envio.id,
           shipping_status = v_envio.status
     WHERE id = v_envio.job_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'OS % nao encontrada para vincular ao envio.', v_envio.job_id
        USING ERRCODE = 'P0002';
    END IF;
  END IF;

  RETURN to_jsonb(v_envio);
END;
$$;

COMMENT ON FUNCTION public.criar_envio(jsonb) IS
  'AT.47: cria o envio e vincula o job numa transacao unica (INSERT + UPDATE). Sem isto, falha no UPDATE deixava envio sem vinculo no job.';

-- Checagem de papel esta dentro da funcao; anon nao executa.
REVOKE ALL ON FUNCTION public.criar_envio(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.criar_envio(jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.criar_envio(jsonb) TO authenticated;
