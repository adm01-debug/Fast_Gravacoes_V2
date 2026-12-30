-- N.36b — os 3 crons de ranking do operador (110 diário, 111 semanal, 112
-- mensal) falham em 100% das execuções desde 06/12:
--   ERROR: relation "public.gamification_settings" does not exist
--
-- Causa: a N.36 (20261206180000) implementou `refresh_operator_rankings` lendo
-- a taxa de peças por minuto em `public.gamification_settings`, tabela que a
-- 20261001150000_drop_dead_tables_and_functions.sql já havia DROPADO em 01/10
-- por nunca ter sido consultada. Pior: mesmo quando existia, a tabela só tinha
-- as chaves achievement_types, points_config e ranking_periods — a chave
-- 'productivity_rate' nunca foi gravada, então o COALESCE sempre caía no
-- fallback 1. O SELECT nunca entregou valor nenhum; só passou a derrubar a
-- função quando a tabela sumiu.
--
-- Correção: tirar a leitura morta e manter a taxa em 1, que é exatamente o
-- valor que a fórmula sempre usou. Zero mudança de resultado, 3 crons voltam
-- a rodar. Recriar `gamification_settings` seria inventar dado: a tabela foi
-- dropada de propósito e nunca teve a chave que esta função procura.
--
-- A funcionalidade está viva: `operator_rankings` é lida por
-- src/hooks/useGamification.ts:103 e o recálculo manual chama a edge function
-- calculate-rankings — que, pelos crons 105 e 119, só recalcula o período
-- 'weekly' (default do body vazio). Os períodos daily e monthly só saem destes
-- 3 jobs, por isso eles ficam.
--
-- Nada de DROP: a função tem uso e src/test/funcoesSqlMortasMigrations.test.ts
-- trava qualquer migration que a apague.
--
-- CREATE OR REPLACE preserva os privilégios atuais (a 20261206110100 revogou
-- EXECUTE de PUBLIC/anon; `authenticated` continua).

CREATE OR REPLACE FUNCTION public.refresh_operator_rankings(p_type TEXT)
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

-- Verificação (depois do deploy):
--   SELECT public.refresh_operator_rankings('daily');
--   SELECT jobid, status, return_message FROM cron.job_run_details
--    WHERE jobid IN (110, 111, 112) ORDER BY start_time DESC LIMIT 3;
