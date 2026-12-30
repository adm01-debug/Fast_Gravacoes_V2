-- O cron do ranking roda às 02:05, 02:15 e 02:25 UTC, ou seja, pouco depois das 23h em São Paulo.
-- `refresh_operator_rankings` usava CURRENT_DATE (UTC), já no dia seguinte: o diário só via a produção
-- a partir das 21h e o semanal/mensal trocavam de período sem contar o último dia.
--
-- Passa a usar o dia de São Paulo (mesma regra de supabase/functions/_shared/dateBrt.ts) e, na primeira
-- execução depois da virada, recalcula o período que fechou. Horários do cron não mudam.
--
-- Parte da definição vigente (20261223140000); CREATE OR REPLACE preserva os privilégios. Idempotente.

CREATE OR REPLACE FUNCTION public.refresh_operator_rankings(p_type TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  -- Dia de negócio de São Paulo: o banco roda em UTC e o cron das 02:05 UTC ainda é o dia anterior aqui.
  v_hoje DATE := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_ref DATE;
  v_unidade TEXT := CASE p_type WHEN 'daily' THEN 'day' WHEN 'weekly' THEN 'week' ELSE 'month' END;
  v_inicio DATE;
  v_fim DATE;
  -- Taxa de peças por minuto: constante 1, o valor efetivo desde a N.36.
  v_pecas_por_minuto NUMERIC := 1;
BEGIN
  IF p_type NOT IN ('daily', 'weekly', 'monthly') THEN
    RAISE EXCEPTION 'ranking_type invalido: % (esperado daily, weekly ou monthly)', p_type;
  END IF;

  -- O cron roda antes da meia-noite: o que termina depois dele só entra se o período
  -- que acabou ontem (dia, semana ou mês) for recalculado na execução seguinte.
  FOREACH v_ref IN ARRAY ARRAY[v_hoje - 1, v_hoje] LOOP
  v_inicio := date_trunc(v_unidade, v_ref)::date;
  CONTINUE WHEN v_ref < v_hoje AND v_inicio = date_trunc(v_unidade, v_hoje)::date;
  v_fim := v_ref;

  WITH producao AS (
    SELECT
      j.operator_id,
      COALESCE(SUM(j.produced_quantity), 0)::int AS produzido,
      COALESCE(SUM(j.lost_pieces), 0)::int AS perdido,
      COALESCE(SUM(j.estimated_duration), 0)::numeric AS minutos_estimados
    FROM public.jobs j
    WHERE j.status = 'finished'
      AND j.operator_id IS NOT NULL
      AND j.actual_end_time IS NOT NULL
      AND (j.actual_end_time AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN v_inicio AND v_fim
    GROUP BY j.operator_id
  ),
  calculado AS (
    SELECT
      operator_id,
      produzido,
      CASE WHEN produzido > 0
           THEN ROUND(((produzido - perdido)::numeric / produzido) * 100, 2)
           ELSE 0 END AS qualidade,
      CASE WHEN minutos_estimados > 0 AND v_pecas_por_minuto > 0
           THEN ROUND((produzido::numeric / (minutos_estimados * v_pecas_por_minuto)) * 100, 2)
           ELSE 0 END AS eficiencia,
      produzido
        + GREATEST(
            0,
            ROUND(
              CASE WHEN produzido > 0
                   THEN ((produzido - perdido)::numeric / produzido) * 100 - 90
                   ELSE 0 END
            )::int * 10
          ) AS pontos
    FROM producao
  ),
  ranqueado AS (
    SELECT
      c.*,
      ROW_NUMBER() OVER (ORDER BY c.pontos DESC, c.produzido DESC, c.operator_id)::int AS posicao
    FROM calculado c
  )
  INSERT INTO public.operator_rankings (
    operator_id, ranking_type, position, total_points,
    total_produced, efficiency_rate, quality_rate,
    period_start, period_end, calculated_at
  )
  SELECT
    r.operator_id, p_type, r.posicao, r.pontos,
    r.produzido, LEAST(r.eficiencia, 999.99), LEAST(r.qualidade, 999.99),
    v_inicio, v_fim, now()
  FROM ranqueado r
  ON CONFLICT (operator_id, ranking_type, period_start, period_end)
  DO UPDATE SET
    position = EXCLUDED.position,
    total_points = EXCLUDED.total_points,
    total_produced = EXCLUDED.total_produced,
    efficiency_rate = EXCLUDED.efficiency_rate,
    quality_rate = EXCLUDED.quality_rate,
    calculated_at = now();
  END LOOP;
END;
$$;
