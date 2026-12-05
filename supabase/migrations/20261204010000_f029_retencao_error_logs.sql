-- Etapa 029 (BD-02) — retenção dos registros de erro.
--
-- Medido em produção em 2026-12-04: public.error_logs com 2.843.357 linhas e
-- 1.341 MB, de um banco de 1.448 MB (93%). A geração já está sob controle
-- (1.319 linhas nos últimos 7 dias, só warnings), mas 2,7 milhões de linhas
-- vieram do pico de 2026-11-09 a 2026-11-25, quando havia um erro por tentativa
-- de mudar status de OS (etapa 027). Com retenção de 30 dias esse passivo
-- continuaria no banco até o fim de dezembro.
--
-- A janela passa a ser de 14 dias — o mesmo valor já usado para
-- query_telemetry e telemetry_traces, e o dobro do maior filtro exposto na tela
-- de telemetria (AdminTelemetriaPage: 1h, 6h, 24h, 7d e período personalizado).
-- Nenhuma outra tabela da função muda; o corpo abaixo é o DDL que está vivo em
-- produção (conferido por pg_get_functiondef em 2026-12-04, 11 tabelas), com
-- search_path fixado em public, pg_temp para não resolver nomes por caminho
-- herdado do chamador.
--
-- O DELETE não devolve espaço ao sistema de arquivos. A recuperação é um
-- VACUUM FULL, que bloqueia a tabela e exige espaço livre equivalente: está
-- descrito no RUNBOOK e roda fora da janela de produção.

CREATE OR REPLACE FUNCTION public.purge_old_logs()
 RETURNS TABLE(table_name text, deleted_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_deleted BIGINT;
  v_lote    BIGINT;
  v_limite  TIMESTAMPTZ := clock_timestamp() + INTERVAL '90 seconds';
BEGIN
  -- O cron roda no mesmo Postgres do PostgREST, com statement_timeout de 2 min
  -- (medido em produção). O primeiro dia da retenção nova precisa apagar um
  -- passivo de 2,3 milhões de linhas de uma vez, e um único DELETE estoura o
  -- limite e desfaz tudo — o mesmo aconteceria com o cron diário, e a tabela
  -- nunca encolheria. Cada tabela abaixo é apagada em lotes, alternando as
  -- tabelas enquanto houver tempo. O que sobrar fica para a execução seguinte
  -- (o job das 03:15 roda todo dia).
  v_deleted := 0;
  LOOP
    EXIT WHEN clock_timestamp() > v_limite;
    DELETE FROM public.rate_limit_logs WHERE id IN (
      SELECT id FROM public.rate_limit_logs WHERE created_at < now() - INTERVAL '7 days' LIMIT 5000
    );
    GET DIAGNOSTICS v_lote = ROW_COUNT;
    v_deleted := v_deleted + v_lote;
    EXIT WHEN v_lote = 0;
  END LOOP;
  table_name := 'rate_limit_logs'; deleted_count := v_deleted; RETURN NEXT;

  v_deleted := 0;
  LOOP
    EXIT WHEN clock_timestamp() > v_limite;
    DELETE FROM public.login_audit WHERE id IN (
      SELECT id FROM public.login_audit WHERE created_at < now() - INTERVAL '90 days' LIMIT 5000
    );
    GET DIAGNOSTICS v_lote = ROW_COUNT;
    v_deleted := v_deleted + v_lote;
    EXIT WHEN v_lote = 0;
  END LOOP;
  table_name := 'login_audit'; deleted_count := v_deleted; RETURN NEXT;

  v_deleted := 0;
  LOOP
    EXIT WHEN clock_timestamp() > v_limite;
    DELETE FROM public.security_events WHERE id IN (
      SELECT id FROM public.security_events WHERE created_at < now() - INTERVAL '180 days' LIMIT 5000
    );
    GET DIAGNOSTICS v_lote = ROW_COUNT;
    v_deleted := v_deleted + v_lote;
    EXIT WHEN v_lote = 0;
  END LOOP;
  table_name := 'security_events'; deleted_count := v_deleted; RETURN NEXT;

  v_deleted := 0;
  LOOP
    EXIT WHEN clock_timestamp() > v_limite;
    DELETE FROM public.webhook_logs WHERE id IN (
      SELECT id FROM public.webhook_logs WHERE created_at < now() - INTERVAL '30 days' LIMIT 5000
    );
    GET DIAGNOSTICS v_lote = ROW_COUNT;
    v_deleted := v_deleted + v_lote;
    EXIT WHEN v_lote = 0;
  END LOOP;
  table_name := 'webhook_logs'; deleted_count := v_deleted; RETURN NEXT;

  -- Etapa 029: era 30 dias.
  v_deleted := 0;
  LOOP
    EXIT WHEN clock_timestamp() > v_limite;
    DELETE FROM public.error_logs WHERE id IN (
      SELECT id FROM public.error_logs WHERE created_at < now() - INTERVAL '14 days' LIMIT 5000
    );
    GET DIAGNOSTICS v_lote = ROW_COUNT;
    v_deleted := v_deleted + v_lote;
    EXIT WHEN v_lote = 0;
  END LOOP;
  table_name := 'error_logs'; deleted_count := v_deleted; RETURN NEXT;

  v_deleted := 0;
  LOOP
    EXIT WHEN clock_timestamp() > v_limite;
    DELETE FROM public.geo_blocking_logs WHERE id IN (
      SELECT id FROM public.geo_blocking_logs WHERE created_at < now() - INTERVAL '60 days' LIMIT 5000
    );
    GET DIAGNOSTICS v_lote = ROW_COUNT;
    v_deleted := v_deleted + v_lote;
    EXIT WHEN v_lote = 0;
  END LOOP;
  table_name := 'geo_blocking_logs'; deleted_count := v_deleted; RETURN NEXT;

  v_deleted := 0;
  LOOP
    EXIT WHEN clock_timestamp() > v_limite;
    DELETE FROM public.push_notifications WHERE id IN (
      SELECT id FROM public.push_notifications WHERE created_at < now() - INTERVAL '60 days'
      AND status IN ('sent', 'delivered', 'failed') LIMIT 5000
    );
    GET DIAGNOSTICS v_lote = ROW_COUNT;
    v_deleted := v_deleted + v_lote;
    EXIT WHEN v_lote = 0;
  END LOOP;
  table_name := 'push_notifications'; deleted_count := v_deleted; RETURN NEXT;

  v_deleted := 0;
  LOOP
    EXIT WHEN clock_timestamp() > v_limite;
    DELETE FROM public.query_telemetry WHERE id IN (
      SELECT id FROM public.query_telemetry WHERE created_at < now() - INTERVAL '14 days' LIMIT 5000
    );
    GET DIAGNOSTICS v_lote = ROW_COUNT;
    v_deleted := v_deleted + v_lote;
    EXIT WHEN v_lote = 0;
  END LOOP;
  table_name := 'query_telemetry'; deleted_count := v_deleted; RETURN NEXT;

  v_deleted := 0;
  LOOP
    EXIT WHEN clock_timestamp() > v_limite;
    DELETE FROM public.telemetry_traces WHERE id IN (
      SELECT id FROM public.telemetry_traces WHERE created_at < now() - INTERVAL '14 days' LIMIT 5000
    );
    GET DIAGNOSTICS v_lote = ROW_COUNT;
    v_deleted := v_deleted + v_lote;
    EXIT WHEN v_lote = 0;
  END LOOP;
  table_name := 'telemetry_traces'; deleted_count := v_deleted; RETURN NEXT;

  v_deleted := 0;
  LOOP
    EXIT WHEN clock_timestamp() > v_limite;
    DELETE FROM public.edge_health_history WHERE id IN (
      SELECT id FROM public.edge_health_history WHERE captured_at < now() - INTERVAL '30 days' LIMIT 5000
    );
    GET DIAGNOSTICS v_lote = ROW_COUNT;
    v_deleted := v_deleted + v_lote;
    EXIT WHEN v_lote = 0;
  END LOOP;
  table_name := 'edge_health_history'; deleted_count := v_deleted; RETURN NEXT;

  RETURN;
END;
$function$;
