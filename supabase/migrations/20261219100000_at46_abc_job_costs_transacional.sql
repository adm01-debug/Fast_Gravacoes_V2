-- AT.46: o calculo do custo ABC do job fazia DELETE e depois INSERT em dois
-- round-trips separados (useABCMutations.ts:38-44 e :98). Se o INSERT falhasse
-- - por rede, por RLS ou por colisao com a UNIQUE - as linhas antigas ja
-- tinham ido embora e o custo do job desaparecia. Esta funcao faz as duas
-- operacoes numa transacao unica: ou o custo novo entra inteiro, ou o antigo
-- fica intacto.
CREATE OR REPLACE FUNCTION public.replace_abc_job_costs(
  p_job_id uuid,
  p_costs jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_inserted integer;
BEGIN
  IF p_job_id IS NULL THEN
    RAISE EXCEPTION 'p_job_id e obrigatorio' USING ERRCODE = '22023';
  END IF;

  IF p_costs IS NULL OR jsonb_typeof(p_costs) <> 'array' THEN
    RAISE EXCEPTION 'p_costs deve ser um array JSON' USING ERRCODE = '22023';
  END IF;

  -- Mesmo recorte das policies de escrita de abc_job_costs: quem esta na
  -- operacao nao recalcula custo; coordenacao, gerencia e admin sim.
  IF NOT (
    has_role(auth.uid(), 'coordinator'::app_role)
    OR has_role(auth.uid(), 'manager'::app_role)
    OR app_private.has_role(auth.uid(), 'admin'::app_role)
  ) THEN
    RAISE EXCEPTION 'Sem permissao para recalcular o custo deste job'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.abc_job_costs WHERE job_id = p_job_id;

  -- jsonb_populate_recordset usa a propria tabela como molde: coluna nova
  -- entra sem precisar mexer nesta funcao. Colunas com DEFAULT (id,
  -- calculated_at, created_at) ficam de fora e o default assume.
  INSERT INTO public.abc_job_costs (
    job_id, activity_id, cost_pool_id, driver_quantity, unit_rate, total_cost
  )
  SELECT
    p_job_id, c.activity_id, c.cost_pool_id, c.driver_quantity, c.unit_rate, c.total_cost
  FROM jsonb_populate_recordset(
    NULL::public.abc_job_costs,
    p_costs
  ) AS c;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

COMMENT ON FUNCTION public.replace_abc_job_costs(uuid, jsonb) IS
  'AT.46: troca os custos de um job numa transacao unica (DELETE + INSERT). Sem isto, falha no INSERT deixava o job sem custo.';

-- A funcao roda como quem chama (SECURITY INVOKER), entao a RLS de
-- abc_job_costs continua valendo. Authenticated pode executar: a checagem de
-- papel esta dentro da funcao. anon nao.
REVOKE ALL ON FUNCTION public.replace_abc_job_costs(uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.replace_abc_job_costs(uuid, jsonb) FROM anon;
GRANT EXECUTE ON FUNCTION public.replace_abc_job_costs(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.replace_abc_job_costs(uuid, jsonb) TO service_role;
