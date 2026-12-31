-- Desfaz 20261231246000_ranking_usa_o_dia_de_sao_paulo.
--
-- Devolve refresh_operator_rankings ao corpo vigente da 20261223140000 (dia em
-- UTC e periodo unico). Copia fiel: o texto abaixo e o daquela migration.
-- Dentro de DO porque o psql recusa CREATE FUNCTION dentro de bloco BEGIN/COMMIT.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

DO $corpo$
DECLARE
  v_def text;
BEGIN
  v_def := $def$CREATE OR REPLACE FUNCTION public.refresh_operator_rankings(p_type TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_inicio DATE;
  v_fim DATE;
  -- Taxa de peças por minuto: constante 1, o valor efetivo desde a N.36.
  v_pecas_por_minuto NUMERIC := 1;
BEGIN
  IF p_type NOT IN ('daily', 'weekly', 'monthly') THEN
    RAISE EXCEPTION 'ranking_type invalido: % (esperado daily, weekly ou monthly)', p_type;
  END IF;

  v_inicio := CASE p_type
    WHEN 'daily' THEN CURRENT_DATE
    WHEN 'weekly' THEN date_trunc('week', CURRENT_DATE)::date
    ELSE date_trunc('month', CURRENT_DATE)::date
  END;
  v_fim := CURRENT_DATE;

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
      AND j.actual_end_time::date BETWEEN v_inicio AND v_fim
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
END;
$$;

$def$;
  EXECUTE v_def;
END;
$corpo$;

COMMIT;
