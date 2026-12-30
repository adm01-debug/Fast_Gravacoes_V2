-- Porta `indicadores-360` do Fast (E321).
--
-- O Promo 360 le os sistemas donos por esta porta, em intervalo fixo, e nao
-- recalcula conta de outro sistema. O contrato e o modelo em
-- docs/contratos/indicadores-360/_modelo.md (Promo_360_V1).
--
-- Regras que a funcao respeita:
--   * devolve indicador JA CALCULADO. Nada de linha crua.
--   * sem dado -> o item NAO vai na resposta. Nunca zero no lugar de "sem dado".
--   * so vale o que aconteceu a partir da data de estreia.
--   * sem dado pessoal: `operator_id` nao vira recorte nominal; o recorte de
--     pessoa so existe quando o setor de origem manda `dp_colaborador_id`.
--
-- Chave: uma por consumidor, em `indicadores_360_chaves` (Vault do consumidor).
-- Sem registro ativo para o Promo 360, a funcao recusa (42501 -> 401).


-- A porta depende de extensions.digest (pgcrypto).
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ---------------------------------------------------------------------------
-- Chaves de leitura da porta. Guarda so o hash: o valor em claro fica no
-- Vault do consumidor, nunca aqui.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.indicadores_360_chaves (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome       text NOT NULL,
  empresa_id text,
  chave_hash text NOT NULL UNIQUE,
  ativo      boolean NOT NULL DEFAULT true,
  expira_em  timestamptz,
  criado_em  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.indicadores_360_chaves IS
  'Chaves de leitura da porta indicadores-360. Uma por consumidor; guarda so o hash sha256.';

ALTER TABLE public.indicadores_360_chaves ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.indicadores_360_chaves FROM anon, authenticated;
GRANT ALL ON public.indicadores_360_chaves TO service_role;

-- Ninguem le a tabela por PostgREST: a funcao SECURITY DEFINER e a unica porta.
DROP POLICY IF EXISTS "indicadores_360_chaves so pelo dono" ON public.indicadores_360_chaves;
CREATE POLICY "indicadores_360_chaves so pelo dono"
  ON public.indicadores_360_chaves
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);

-- Ninguem le a tabela por PostgREST: a funcao SECURITY DEFINER e a unica porta.


CREATE OR REPLACE FUNCTION public.indicadores_360_fast(p_chave text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  -- Data de estreia: antes dela o dado nao e real e nao entra na conta.
  -- Ajustar para a data acordada com o dono quando a implantacao fechar.
  c_estreia constant date := DATE '2027-01-05';

  -- Status que contam como "ordem viva" (ocupa a maquina, ainda vai produzir).
  c_abertos constant text[] := ARRAY[
    'queue','scheduled','ready','production','paused','delayed',
    'rework','buffer','packaging','waiting_art','waiting_material'
  ];
  -- Esperas: a OS existe mas nao pode comecar.
  c_esperando constant text[] := ARRAY['waiting_art','waiting_material'];

  v_empresa    text;
  v_nome       text;
  v_itens      jsonb := '[]'::jsonb;
  v_hoje       date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_mes_ini    date := date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo'))::date;
  v_sem_ini    date := date_trunc('week', (now() AT TIME ZONE 'America/Sao_Paulo'))::date;

  v_n          int;
  v_valor      numeric;
  v_rec        record;
  v_ini        date;
  v_fim        date;
BEGIN
  -- ---- 1. autenticacao da chave ----
  SELECT c.nome, c.empresa_id INTO v_nome, v_empresa
    FROM public.indicadores_360_chaves c
   WHERE c.chave_hash = encode(extensions.digest(p_chave, 'sha256'), 'hex')
     AND c.ativo
     AND (c.expira_em IS NULL OR c.expira_em > now())
   LIMIT 1;

  IF v_nome IS NULL THEN
    RAISE EXCEPTION 'chave invalida para indicadores-360' USING ERRCODE = '42501';
  END IF;

  v_ini := GREATEST(v_mes_ini, c_estreia);
  v_fim := v_hoje;

  -- ---- 2. P07.F1.I01 ordens em risco de atraso (hoje) ----
  SELECT count(*) INTO v_n
    FROM public.jobs j
   WHERE j.status = ANY (c_abertos)
     AND j.scheduled_date IS NOT NULL
     AND j.scheduled_date::date < v_hoje;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F1.I01',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'dia', 'inicio', v_hoje, 'fim', v_hoje),
      'valor', v_n,
      'unidade', 'ordens',
      'n_amostra', v_n,
      'referencia_abrir', '/producao?filtro=em-risco'
    );
  END IF;

  -- ---- 3. P07.F1.I02 saida no prazo (mes corrente) ----
  SELECT count(*) INTO v_n
    FROM public.jobs j
   WHERE j.status = 'finished'
     AND j.end_time IS NOT NULL
     AND (j.end_time AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN v_ini AND v_fim
     AND j.scheduled_date IS NOT NULL
     AND (j.end_time AT TIME ZONE 'America/Sao_Paulo')::date <= j.scheduled_date::date;
  IF v_n > 0 THEN
    SELECT round(100.0 * v_n / NULLIF(count(*), 0), 1) INTO v_valor
      FROM public.jobs j
     WHERE j.status = 'finished'
       AND j.end_time IS NOT NULL
       AND (j.end_time AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN v_ini AND v_fim;
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F1.I02',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'dia', 'inicio', v_ini, 'fim', v_fim),
      'valor', v_valor,
      'unidade', '%',
      'n_amostra', (SELECT count(*) FROM public.jobs j
                     WHERE j.status = 'finished' AND j.end_time IS NOT NULL
                       AND (j.end_time AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN v_ini AND v_fim),
      'referencia_abrir', '/producao?filtro=concluidas'
    );
  END IF;

  -- ---- 4. P07.F1.I03 fila por tecnica e por maquina (agora) ----
  FOR v_rec IN
    SELECT j.technique_id, count(*) AS fila
      FROM public.jobs j
     WHERE j.status = 'queue'
     GROUP BY j.technique_id
    HAVING count(*) > 0
  LOOP
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F1.I03',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL,
                                    'tecnica', v_rec.technique_id),
      'periodo', jsonb_build_object('tipo', 'agora', 'inicio', v_hoje, 'fim', v_hoje),
      'valor', v_rec.fila,
      'unidade', 'ordens',
      'n_amostra', v_rec.fila,
      'referencia_abrir', '/producao?status=queue'
    );
  END LOOP;

  -- ---- 5. P07.F1.I04 idade da fila (dias da OS mais antiga ainda em fila) ----
  SELECT max(v_hoje - (j.created_at AT TIME ZONE 'America/Sao_Paulo')::date), count(*) INTO v_valor, v_n
    FROM public.jobs j
   WHERE j.status = 'queue';
  IF v_n > 0 AND v_valor IS NOT NULL THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F1.I04',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'agora', 'inicio', v_hoje, 'fim', v_hoje),
      'valor', v_valor,
      'unidade', 'dias',
      'n_amostra', v_n,
      'referencia_abrir', '/producao?status=queue'
    );
  END IF;

  -- ---- 6. P07.F1.I05 tempo de ciclo da ordem (horas, mes corrente) ----
  SELECT count(*), round(avg(EXTRACT(EPOCH FROM (j.end_time - j.start_time)) / 3600.0)::numeric, 2)
    INTO v_n, v_valor
    FROM public.jobs j
   WHERE j.status = 'finished'
     AND j.start_time IS NOT NULL AND j.end_time IS NOT NULL
     AND (j.end_time AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN v_ini AND v_fim;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F1.I05',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'dia', 'inicio', v_ini, 'fim', v_fim),
      'valor', v_valor,
      'unidade', 'horas',
      'n_amostra', v_n,
      'referencia_abrir', '/producao?filtro=concluidas'
    );
  END IF;

  -- ---- 7. P07.F1.I06 carga contra capacidade (horas agendadas / horas do mes) ----
  SELECT count(*), COALESCE(sum(j.estimated_duration), 0) INTO v_n, v_valor
    FROM public.jobs j
   WHERE j.status = ANY (c_abertos)
     AND j.scheduled_date IS NOT NULL
     AND j.scheduled_date::date BETWEEN v_mes_ini AND (v_mes_ini + interval '1 month - 1 day')::date;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F1.I06',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', v_mes_ini,
                                    'fim', (v_mes_ini + interval '1 month - 1 day')::date),
      'valor', v_valor,
      'unidade', 'minutos_agendados',
      'n_amostra', v_n,
      'referencia_abrir', '/producao'
    );
  END IF;

  -- ---- 8. P07.F1.I07 pedidos urgentes encaixados (mes corrente) ----
  SELECT count(*) INTO v_n
    FROM public.jobs j
   WHERE j.status = ANY (c_abertos)
     AND j.priority IN ('urgent','high','critica')
     AND (j.created_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN v_ini AND v_fim;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F1.I07',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'dia', 'inicio', v_ini, 'fim', v_fim),
      'valor', v_n,
      'unidade', 'ordens',
      'n_amostra', v_n,
      'referencia_abrir', '/producao?prioridade=urgente'
    );
  END IF;

  -- ---- 9. P07.F2.I02 retrabalho (mes corrente) ----
  SELECT count(*) INTO v_n
    FROM public.jobs j
   WHERE j.status = 'rework'
     AND j.updated_at::date BETWEEN v_ini AND v_fim;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F2.I02',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'dia', 'inicio', v_ini, 'fim', v_fim),
      'valor', v_n,
      'unidade', 'ordens',
      'n_amostra', v_n,
      'referencia_abrir', '/producao?status=rework'
    );
  END IF;

  -- ---- 10. P07.F2.I03 perda de pecas (mes corrente) ----
  SELECT count(*), COALESCE(sum(pl.quantity), 0) INTO v_n, v_valor
    FROM public.production_losses pl
   WHERE pl.created_at IS NOT NULL
     AND (pl.created_at AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN v_ini AND v_fim;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F2.I03',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'dia', 'inicio', v_ini, 'fim', v_fim),
      'valor', v_valor,
      'unidade', 'pecas',
      'n_amostra', v_n,
      'referencia_abrir', '/producao?filtro=perdas'
    );
  END IF;

  -- ---- 11. P07.F3.I04 tempo de preparo (troca de servico, semana corrente) ----
  SELECT count(*), round(avg(EXTRACT(EPOCH FROM (j.actual_start_time - j.start_time)) / 60.0)::numeric, 1)
    INTO v_n, v_valor
    FROM public.jobs j
   WHERE j.start_time IS NOT NULL
     AND j.actual_start_time IS NOT NULL
     AND j.actual_start_time >= j.start_time
     AND (j.start_time AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN GREATEST(v_sem_ini, c_estreia) AND v_hoje;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F3.I04',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'semana', 'inicio', GREATEST(v_sem_ini, c_estreia), 'fim', v_hoje),
      'valor', v_valor,
      'unidade', 'minutos',
      'n_amostra', v_n,
      'referencia_abrir', '/producao'
    );
  END IF;

  -- ---- 12. P07.F3.I06 paradas de maquina (mes corrente) ----
  SELECT count(*), COALESCE(sum(EXTRACT(EPOCH FROM (COALESCE(md.end_time, now()) - md.start_time)) / 60.0), 0)
    INTO v_n, v_valor
    FROM public.machine_downtime md
   WHERE md.start_time IS NOT NULL
     AND md.start_time::date BETWEEN v_ini AND v_fim;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F3.I06',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'dia', 'inicio', v_ini, 'fim', v_fim),
      'valor', round(v_valor, 1),
      'unidade', 'minutos',
      'n_amostra', v_n,
      'referencia_abrir', '/maquinas?filtro=paradas'
    );
  END IF;

  -- ---- 13. P07.F4.I03 ordens paradas aguardando arte (agora) ----
  SELECT count(*) INTO v_n
    FROM public.jobs j
   WHERE j.status = 'waiting_art';
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F4.I03',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'agora', 'inicio', v_hoje, 'fim', v_hoje),
      'valor', v_n,
      'unidade', 'ordens',
      'n_amostra', v_n,
      'referencia_abrir', '/producao?status=waiting_art'
    );
  END IF;

  -- ---- 14. P07.F4.I04 ordens paradas aguardando material (agora) ----
  SELECT count(*) INTO v_n
    FROM public.jobs j
   WHERE j.status = 'waiting_material';
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P07.F4.I04',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', 'gravacao', 'pessoa', NULL,
                                    'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'agora', 'inicio', v_hoje, 'fim', v_hoje),
      'valor', v_n,
      'unidade', 'ordens',
      'n_amostra', v_n,
      'referencia_abrir', '/producao?status=waiting_material'
    );
  END IF;

  -- ================= Indicadores herdados da PR #1381 (nao perder trabalho) =====
  -- Chão de fábrica (P03) e expedição (P04). Formato identico ao resto do arquivo.

  -- Producao concluida no mes: pecas boas que sairam
  SELECT count(*), COALESCE(sum(j.produced_quantity), 0)
    INTO v_n, v_valor
    FROM public.jobs j
   WHERE j.status = 'finished'
     AND (j.actual_end_time AT TIME ZONE 'America/Sao_Paulo')::date
         BETWEEN GREATEST(v_ini, c_estreia) AND v_fim;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P03.F3.I01',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_ini, c_estreia), 'fim', v_fim),
      'valor', v_valor, 'unidade', 'pecas', 'n_amostra', v_n,
      'referencia_abrir', '/jobs?status=finished'
    );
  END IF;

  -- Perda de producao no mes (pecas que se perderam)
  SELECT count(*), COALESCE(sum(l.quantity), 0)
    INTO v_n, v_valor
    FROM public.production_losses l
   WHERE (l.created_at AT TIME ZONE 'America/Sao_Paulo')::date
         BETWEEN GREATEST(v_ini, c_estreia) AND v_fim;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P03.F3.I02',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_ini, c_estreia), 'fim', v_fim),
      'valor', v_valor, 'unidade', 'pecas', 'n_amostra', v_n,
      'referencia_abrir', '/production-losses'
    );
  END IF;

  -- Percentual de perda sobre o que entrou em producao (usa o v_valor de I02)
  IF v_n > 0 THEN
    SELECT COALESCE(sum(j.produced_quantity + COALESCE(j.lost_pieces, 0)), 0)
      INTO v_valor
      FROM public.jobs j
     WHERE j.status = 'finished'
       AND (j.actual_end_time AT TIME ZONE 'America/Sao_Paulo')::date
           BETWEEN GREATEST(v_ini, c_estreia) AND v_fim;
    IF v_valor > 0 THEN
      v_itens := v_itens || jsonb_build_object(
        'codigo', 'P03.F3.I03',
        'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
        'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_ini, c_estreia), 'fim', v_fim),
        'valor', round(100.0 * (
          SELECT COALESCE(sum(l.quantity), 0) FROM public.production_losses l
           WHERE (l.created_at AT TIME ZONE 'America/Sao_Paulo')::date
                 BETWEEN GREATEST(v_ini, c_estreia) AND v_fim
        ) / v_valor, 2),
        'unidade', '%', 'n_amostra', v_n, 'referencia_abrir', '/production-losses'
      );
    END IF;
  END IF;

  -- Tempo medio de producao (inicio real -> fim real)
  SELECT count(*), round(avg(EXTRACT(EPOCH FROM (j.actual_end_time - j.actual_start_time)) / 3600.0)::numeric, 2)
    INTO v_n, v_valor
    FROM public.jobs j
   WHERE j.status = 'finished'
     AND j.actual_start_time IS NOT NULL AND j.actual_end_time IS NOT NULL
     AND (j.actual_end_time AT TIME ZONE 'America/Sao_Paulo')::date
         BETWEEN GREATEST(v_ini, c_estreia) AND v_fim;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P03.F4.I01',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_ini, c_estreia), 'fim', v_fim),
      'valor', v_valor, 'unidade', 'horas', 'n_amostra', v_n,
      'referencia_abrir', '/jobs?status=finished'
    );
  END IF;

  -- Entregas por etapa de expedicao (agora)
  FOR v_rec IN
    SELECT COALESCE(j.shipping_status, 'sem_expedicao') AS etapa, count(*) AS qtd
      FROM public.jobs j
     WHERE (j.created_at AT TIME ZONE 'America/Sao_Paulo')::date >= c_estreia
       AND j.status <> 'canceled'
     GROUP BY 1
  LOOP
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P04.F2.I01',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', v_rec.etapa, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'agora', 'inicio', c_estreia, 'fim', v_hoje),
      'valor', v_rec.qtd, 'unidade', 'ordens', 'n_amostra', v_rec.qtd,
      'referencia_abrir', '/jobs?shipping=' || v_rec.etapa
    );
  END LOOP;

  -- Manuseio (embalagem) concluido no mes
  SELECT count(*), COALESCE(sum(t.approved_quantity), 0)
    INTO v_n, v_valor
    FROM public.packaging_tasks t
   WHERE t.completed_at IS NOT NULL
     AND (t.completed_at AT TIME ZONE 'America/Sao_Paulo')::date
         BETWEEN GREATEST(v_ini, c_estreia) AND v_fim;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P04.F3.I01',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_ini, c_estreia), 'fim', v_fim),
      'valor', v_valor, 'unidade', 'pecas', 'n_amostra', v_n, 'referencia_abrir', '/packaging'
    );
  END IF;

  -- Manuseio fora do prazo
  SELECT count(*), count(*) FILTER (WHERE COALESCE(t.was_overdue_on_complete, false))
    INTO v_n, v_valor
    FROM public.packaging_tasks t
   WHERE t.completed_at IS NOT NULL
     AND (t.completed_at AT TIME ZONE 'America/Sao_Paulo')::date
         BETWEEN GREATEST(v_ini, c_estreia) AND v_fim;
  IF v_n > 0 AND v_valor > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P04.F3.I02',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_ini, c_estreia), 'fim', v_fim),
      'valor', round(100.0 * v_valor / v_n, 2), 'unidade', '%', 'n_amostra', v_n, 'referencia_abrir', '/packaging'
    );
  END IF;

  -- Fila agora: ordens esperando
  SELECT count(*) INTO v_n
    FROM public.jobs j WHERE j.status IN ('queue', 'ready', 'scheduled');
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P03.F2.I01',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'agora', 'inicio', c_estreia, 'fim', v_hoje),
      'valor', v_n, 'unidade', 'ordens', 'n_amostra', v_n, 'referencia_abrir', '/jobs'
    );
  END IF;
  -- ================= fim do bloco herdado da #1381 =================


  RETURN jsonb_build_object(
    'contrato_versao', '1',
    'fonte', 'fast',
    'gerado_em', to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SSOF'),
    'sinal_de_vida', to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD"T"HH24:MI:SSOF'),
    'data_de_estreia', to_char(c_estreia, 'YYYY-MM-DD'),
    'itens', v_itens
  );
END;
$$;

REVOKE ALL ON FUNCTION public.indicadores_360_fast(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.indicadores_360_fast(text) TO anon, authenticated;

COMMENT ON FUNCTION public.indicadores_360_fast(text) IS
  'Porta somente-leitura indicadores-360 do Fast (E321). Devolve indicadores ja calculados no contrato v1 do Promo 360; item sem dado nao vai na resposta.';
