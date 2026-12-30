-- Etapa N36: refresh_operator_rankings calculava nada.
--
-- A funcao foi criada como placeholder ("Lógica para calcular e inserir/atualizar
-- rankings baseada em logs de producao") e nunca foi implementada: corpo
-- BEGIN END;. operator_rankings fica vazio para sempre, entao o Ranking do
-- operador e o widget do dashboard exibem zero — a gamificacao inteira depende
-- de numero que ninguem calcula.
--
-- Alem de implementar, esta migration agenda o recalculo diario. Sem o cron, a
-- funcao correta continuaria dependendo de alguem chamar a RPC a mao.
--
-- Regras de negocio (explicitas para poder mudar sem ler codigo):
--   * producao = soma de produced_quantity das OS finished no periodo (etapa 283:
--     planejada nao e produzida);
--   * qualidade  = (produzido - perdido) / produzido;
--   * eficiencia = produzido / (tempo estimado * 60 * pecas_por_minuto);
--   * pontos     = produzido + 10 por ponto percentual de qualidade acima de 90;
--   * posicao    = ordem por total_points (empate desempata por produzido).
--
-- Idempotente: recalcula o periodo e faz UPSERT por (operator, tipo, periodo).
-- A tabela tem `calculated_at` (nao created_at/updated_at): e a coluna que
-- useGamification e o widget do dashboard leem como "quando foi apurado".

CREATE OR REPLACE FUNCTION public.refresh_operator_rankings(p_type TEXT)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_inicio DATE;
  v_fim DATE;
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

  -- Taxa de pecas por minuto vem da configuracao, nao fica fixa no codigo.
  SELECT COALESCE(
    (SELECT (setting_value ->> 'pieces_per_minute')::numeric
       FROM public.gamification_settings
      WHERE setting_key = 'productivity_rate' AND is_active
      LIMIT 1),
    1
  ) INTO v_pecas_por_minuto;
  IF v_pecas_por_minuto IS NULL OR v_pecas_por_minuto <= 0 THEN
    v_pecas_por_minuto := 1;
  END IF;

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

-- O UPSERT acima exige a unique de (operator, tipo, periodo) que a primeira
-- criacao da tabela ja previa mas a versao vigente perdeu.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'operator_rankings_operator_periodo_key'
       AND conrelid = 'public.operator_rankings'::regclass
  ) THEN
    ALTER TABLE public.operator_rankings
      ADD CONSTRAINT operator_rankings_operator_periodo_key
      UNIQUE (operator_id, ranking_type, period_start, period_end);
  END IF;
END;
$$;

-- Recalculo diario dos tres quadros, depois do fechamento do turno da noite.
DO $$
DECLARE
  v_tipo TEXT;
BEGIN
  IF to_regprocedure('cron.schedule(text,text,text)') IS NULL THEN
    RAISE WARNING 'pg_cron ausente: recalculo do ranking (N36) nao foi agendado.';
    RETURN;
  END IF;

  FOREACH v_tipo IN ARRAY ARRAY['daily', 'weekly', 'monthly'] LOOP
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'refresh-operator-rankings-' || v_tipo) THEN
      PERFORM cron.unschedule('refresh-operator-rankings-' || v_tipo);
    END IF;
    PERFORM cron.schedule(
      'refresh-operator-rankings-' || v_tipo,
      CASE v_tipo WHEN 'daily' THEN '5 2 * * *'
                  WHEN 'weekly' THEN '15 2 * * *'
                  ELSE '25 2 * * *' END,
      format('SELECT public.refresh_operator_rankings(%L)', v_tipo)
    );
  END LOOP;
END;
$$;

-- Verificacao: SELECT jobname, schedule, active FROM cron.job
--              WHERE jobname LIKE 'refresh-operator-rankings-%';
--              SELECT public.refresh_operator_rankings('daily');
