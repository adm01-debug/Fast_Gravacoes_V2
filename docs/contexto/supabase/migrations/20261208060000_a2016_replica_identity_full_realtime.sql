-- A.20.16 / A.20.67: REPLICA IDENTITY FULL nas tabelas publicadas em Realtime.
--
-- Medido: docs/contexto/supabase/realtime.md:15-27 mostrava as tabelas da
-- publicacao `supabase_realtime` quase todas com replica identity `default`, e
-- docs/contexto/supabase/lints.md:98-110 abria um lint
-- `realtime_replica_identity` por tabela nessa situacao (2 na versao antiga,
-- 25 hoje). Nenhuma migration do repo aplicava REPLICA IDENTITY FULL.
--
-- Efeito no produto: com replica identity `default`, o evento DELETE e o UPDATE
-- chegam ao Realtime apenas com a chave primaria no registro antigo — sem as
-- demais colunas o Supabase Realtime nao consegue avaliar a policy de RLS nem o
-- filtro do canal sobre a linha antiga, e o evento e descartado. Resultado:
-- item apagado na tela de um usuario continua aparecendo na tela dos demais, e
-- assinatura com filtro (ex.: jobs por assigned_operator_id) nunca recebe
-- DELETE.
--
-- Excecao registrada: as trilhas de auditoria (security_events, login_audit,
-- query_telemetry, rate_limit_logs, geo_blocking_logs, tpm_notification_logs)
-- sao somente INSERT, nao tem UPDATE/DELETE por ninguem, e recebem muito
-- trafego — REPLICA IDENTITY FULL nelas so aumentaria o WAL sem nenhum ganho
-- de comportamento. Ficam fora por decisao, nao por esquecimento.
--
-- O bloco e dinamico: percorre a publicacao real (`pg_publication_tables`) e
-- so altera o que ainda esta em `default`, entao pode rodar mais de uma vez e
-- cobre tabela publicada por migration futura.

DO $$
DECLARE
  v_somente_insert text[] := ARRAY[
    'security_events',
    'login_audit',
    'query_telemetry',
    'rate_limit_logs',
    'geo_blocking_logs',
    'tpm_notification_logs'
  ];
  v_tabela   text;
  v_alteradas text[] := ARRAY[]::text[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE NOTICE 'publicacao supabase_realtime inexistente; nada a fazer';
    RETURN;
  END IF;

  FOR v_tabela IN
    SELECT t.tablename
      FROM pg_publication_tables t
      JOIN pg_namespace n ON n.nspname = t.schemaname
      JOIN pg_class c ON c.relname = t.tablename AND c.relnamespace = n.oid
     WHERE t.pubname = 'supabase_realtime'
       AND t.schemaname = 'public'
       AND NOT (t.tablename = ANY (v_somente_insert))
       AND c.relreplident <> 'f'
     ORDER BY t.tablename
  LOOP
    EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', v_tabela);
    v_alteradas := v_alteradas || v_tabela;
  END LOOP;

  IF cardinality(v_alteradas) = 0 THEN
    RAISE NOTICE 'replica identity full: nenhuma tabela pendente';
  ELSE
    RAISE NOTICE 'replica identity full aplicada em % tabela(s): %',
      cardinality(v_alteradas), array_to_string(v_alteradas, ', ');
  END IF;
END
$$
