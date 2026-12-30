-- Porta `indicadores-360` do Fast Gravacoes V2 (etapa E321).
--
-- O Promo 360 le os sistemas donos por esta porta, em intervalo fixo, e nao
-- recalcula conta de outro sistema. O modelo e o do Champions
-- (`20270265000000_porta_indicadores_360_champions.sql`), aprovado pelo dono em 23/12.
--
-- Regras que a funcao respeita (as mesmas do modelo):
--   * devolve indicador JA CALCULADO. Nada de linha crua.
--   * sem dado -> o item NAO vai na resposta. Nunca zero no lugar de "sem dado".
--   * sem dado pessoal: o recorte `pessoa` sai sempre NULL; operador aparece so como
--     chave quando o indicador e de produtividade por pessoa.
--
-- Chave: uma por consumidor, em `indicadores_360_chaves`. O banco guarda so o hash
-- sha256; o valor em claro fica no Vault do Promo 360. Sem registro ativo, 401.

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
  'Chaves de leitura da porta indicadores-360 (Q70). Uma por consumidor; guarda so o hash sha256.';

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

CREATE OR REPLACE FUNCTION public.indicadores_360_fast(p_chave text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  -- Data de estreia (Q51/Q55): antes dela o dado nao e real e nao entra na conta.
  c_estreia constant date := DATE '2027-01-01';
  v_empresa    text;
  v_nome       text;
  v_itens      jsonb := '[]'::jsonb;
  v_hoje       date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_inicio_mes date := date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo'))::date;
  v_fim_mes    date := (date_trunc('month', (now() AT TIME ZONE 'America/Sao_Paulo')) + interval '1 month - 1 day')::date;
  v_n          int;
  v_valor      numeric;
  v_rec        record;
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

  -- ---- 2. Producao concluida no mes: pecas boas que sairam ----
  SELECT count(*), COALESCE(sum(j.produced_quantity), 0)
    INTO v_n, v_valor
    FROM public.jobs j
   WHERE j.status = 'finished'
     AND (j.actual_end_time AT TIME ZONE 'America/Sao_Paulo')::date
         BETWEEN GREATEST(v_inicio_mes, c_estreia) AND v_fim_mes;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P03.F3.I01',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_inicio_mes, c_estreia), 'fim', v_fim_mes),
      'valor', v_valor,
      'unidade', 'pecas',
      'n_amostra', v_n,
      'referencia_abrir', '/jobs?status=finished'
    );
  END IF;

  -- ---- 3. Perda de producao no mes (pecas que se perderam) ----
  SELECT count(*), COALESCE(sum(l.quantity), 0)
    INTO v_n, v_valor
    FROM public.production_losses l
   WHERE (l.created_at AT TIME ZONE 'America/Sao_Paulo')::date
         BETWEEN GREATEST(v_inicio_mes, c_estreia) AND v_fim_mes;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P03.F3.I02',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_inicio_mes, c_estreia), 'fim', v_fim_mes),
      'valor', v_valor,
      'unidade', 'pecas',
      'n_amostra', v_n,
      'referencia_abrir', '/production-losses'
    );
  END IF;

  -- ---- 4. Percentual de perda sobre o que entrou em producao ----
  IF v_n > 0 THEN
    SELECT COALESCE(sum(j.produced_quantity + COALESCE(j.lost_pieces, 0)), 0)
      INTO v_valor
      FROM public.jobs j
     WHERE j.status = 'finished'
       AND (j.actual_end_time AT TIME ZONE 'America/Sao_Paulo')::date
           BETWEEN GREATEST(v_inicio_mes, c_estreia) AND v_fim_mes;
    IF v_valor > 0 THEN
      v_itens := v_itens || jsonb_build_object(
        'codigo', 'P03.F3.I03',
        'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
        'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_inicio_mes, c_estreia), 'fim', v_fim_mes),
        'valor', round(100.0 * (
          SELECT COALESCE(sum(l.quantity), 0)
            FROM public.production_losses l
           WHERE (l.created_at AT TIME ZONE 'America/Sao_Paulo')::date
                 BETWEEN GREATEST(v_inicio_mes, c_estreia) AND v_fim_mes
        ) / v_valor, 2),
        'unidade', '%',
        'n_amostra', v_n,
        'referencia_abrir', '/production-losses'
      );
    END IF;
  END IF;

  -- ---- 5. Tempo medio de producao (inicio real -> fim real) ----
  SELECT count(*) INTO v_n
    FROM public.jobs j
   WHERE j.status = 'finished'
     AND j.actual_start_time IS NOT NULL
     AND j.actual_end_time IS NOT NULL
     AND (j.actual_end_time AT TIME ZONE 'America/Sao_Paulo')::date
         BETWEEN GREATEST(v_inicio_mes, c_estreia) AND v_fim_mes;
  IF v_n > 0 THEN
    SELECT round(avg(EXTRACT(EPOCH FROM (j.actual_end_time - j.actual_start_time)) / 3600.0)::numeric, 2)
      INTO v_valor
      FROM public.jobs j
     WHERE j.status = 'finished'
       AND j.actual_start_time IS NOT NULL
       AND j.actual_end_time IS NOT NULL
       AND (j.actual_end_time AT TIME ZONE 'America/Sao_Paulo')::date
           BETWEEN GREATEST(v_inicio_mes, c_estreia) AND v_fim_mes;
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P03.F4.I01',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_inicio_mes, c_estreia), 'fim', v_fim_mes),
      'valor', v_valor,
      'unidade', 'horas',
      'n_amostra', v_n,
      'referencia_abrir', '/jobs?status=finished'
    );
  END IF;

  -- ---- 6. Entregas por etapa de expedicao (agora) ----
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
      'valor', v_rec.qtd,
      'unidade', 'ordens',
      'n_amostra', v_rec.qtd,
      'referencia_abrir', '/jobs?shipping=' || v_rec.etapa
    );
  END LOOP;

  -- ---- 7. Manuseio (embalagem) concluido no mes ----
  SELECT count(*), COALESCE(sum(t.approved_quantity), 0)
    INTO v_n, v_valor
    FROM public.packaging_tasks t
   WHERE t.completed_at IS NOT NULL
     AND (t.completed_at AT TIME ZONE 'America/Sao_Paulo')::date
         BETWEEN GREATEST(v_inicio_mes, c_estreia) AND v_fim_mes;
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P04.F3.I01',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_inicio_mes, c_estreia), 'fim', v_fim_mes),
      'valor', v_valor,
      'unidade', 'pecas',
      'n_amostra', v_n,
      'referencia_abrir', '/packaging'
    );
  END IF;

  -- ---- 8. Manuseio fora do prazo (aviso em 75% do SLA) ----
  SELECT count(*), count(*) FILTER (WHERE COALESCE(t.was_overdue_on_complete, false))
    INTO v_n, v_valor
    FROM public.packaging_tasks t
   WHERE t.completed_at IS NOT NULL
     AND (t.completed_at AT TIME ZONE 'America/Sao_Paulo')::date
         BETWEEN GREATEST(v_inicio_mes, c_estreia) AND v_fim_mes;
  IF v_n > 0 AND v_valor > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P04.F3.I02',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'mes', 'inicio', GREATEST(v_inicio_mes, c_estreia), 'fim', v_fim_mes),
      'valor', round(100.0 * v_valor / v_n, 2),
      'unidade', '%',
      'n_amostra', v_n,
      'referencia_abrir', '/packaging'
    );
  END IF;

  -- ---- 9. Fila agora: ordens esperando (so conta, nao e indicador de qualidade) ----
  SELECT count(*), COALESCE(sum(j.quantity), 0)
    INTO v_n, v_valor
    FROM public.jobs j
   WHERE j.status IN ('queue', 'ready', 'scheduled');
  IF v_n > 0 THEN
    v_itens := v_itens || jsonb_build_object(
      'codigo', 'P03.F2.I01',
      'recorte', jsonb_build_object('empresa', v_empresa, 'setor', NULL, 'pessoa', NULL, 'cliente', NULL, 'ramo', NULL, 'produto', NULL),
      'periodo', jsonb_build_object('tipo', 'agora', 'inicio', c_estreia, 'fim', v_hoje),
      'valor', v_n,
      'unidade', 'ordens',
      'n_amostra', v_n,
      'referencia_abrir', '/jobs'
    );
  END IF;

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

COMMENT ON FUNCTION public.indicadores_360_fast(text) IS
  'Porta indicadores-360 do Fast (E321). Modelo do Champions; devolve so indicador calculado, nunca zero no lugar de sem dado.';

REVOKE ALL ON FUNCTION public.indicadores_360_fast(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.indicadores_360_fast(text) TO anon, authenticated;