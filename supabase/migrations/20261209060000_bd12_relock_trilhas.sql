-- ============================================================================
-- BD-12 (2a rodada): o lockdown das trilhas de auditoria voltou a cair
-- ============================================================================
-- A migration 20261204080000_f218_f223_trilhas_insert_so_servidor.sql removeu a
-- policy `Users can insert own log entries` das 6 trilhas de auditoria. Duas
-- horas depois, 20261204100000_f184_190_rls_subselect.sql recriou essa policy
-- nas MESMAS 6 tabelas (linhas 172..220): ela foi gerada a partir de um dump do
-- banco anterior ao BD-12 e reintroduziu tudo que o lockdown tinha fechado.
--
-- Efeito hoje, em producao: qualquer usuario autenticado insere linha direto em
-- security_events, login_audit, geo_blocking_logs, query_telemetry,
-- rate_limit_logs e tpm_notification_logs — inclusive com user_id NULL, que
-- nunca aponta para o autor. Trilha de auditoria forjavel nao serve como prova.
--
-- O caminho legitimo continua sendo service_role (as edges `security-alert`,
-- `query-telemetry`, `check-login-lockout` e `tpm-notification-test`), que
-- ignora RLS. O SELECT fica intacto: as telas seguem lendo normalmente.
--
-- Idempotente e defensivo: reexecutar nao muda nada, e o bloco final reprova a
-- propria migration se sobrar qualquer policy INSERT para usuario final.
-- ============================================================================

DO $$
DECLARE
  t text;
  r record;
  restantes text;
  tabelas text[] := ARRAY[
    'security_events',
    'login_audit',
    'geo_blocking_logs',
    'query_telemetry',
    'rate_limit_logs',
    'tpm_notification_logs'
  ];
  p text;
BEGIN
  FOREACH t IN ARRAY tabelas LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      RAISE NOTICE 'BD-12: tabela % inexistente, pulando', t;
      CONTINUE;
    END IF;

    -- Lista fixa de nomes nao basta: o dump que recriou as policies usou nomes
    -- diferentes ('Staff can insert own log entries' em login_audit e
    -- geo_blocking_logs). Fecha toda policy de escrita aberta a usuario final.
    FOR p IN
      SELECT pol.policyname
      FROM pg_policies pol
      WHERE pol.schemaname = 'public'
        AND pol.tablename = t
        AND pol.cmd IN ('INSERT', 'ALL')
        AND EXISTS (
          SELECT 1 FROM unnest(pol.roles) AS papel
          WHERE papel IN ('authenticated', 'anon', 'public')
        )
    LOOP
      -- Nome de policy é identificador, não literal: %I (aspas duplas), não %L.
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p, t);
    END LOOP;

    EXECUTE format('GRANT INSERT ON public.%I TO service_role', t);
    EXECUTE format('GRANT INSERT ON public.%I TO postgres', t);

    FOR r IN
      SELECT pg_get_serial_sequence('public.' || t, a.attname) AS seq
      FROM pg_attribute a
      WHERE a.attrelid = ('public.' || t)::regclass
        AND a.attnum > 0
        AND NOT a.attisdropped
        AND pg_get_serial_sequence('public.' || t, a.attname) IS NOT NULL
    LOOP
      EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO service_role', r.seq);
      EXECUTE format('GRANT USAGE, SELECT ON SEQUENCE %s TO postgres', r.seq);
    END LOOP;
  END LOOP;

  -- Guarda: nenhuma policy INSERT para authenticated/anon pode sobrar. Se
  -- sobrar, a migration falha aqui em vez de deixar a trilha aberta.
  SELECT string_agg(pol.tablename || '.' || pol.policyname, ', ' ORDER BY pol.tablename)
    INTO restantes
  FROM pg_policies pol
  WHERE pol.schemaname = 'public'
    AND pol.cmd IN ('INSERT', 'ALL')
    AND pol.tablename = ANY (tabelas)
    AND EXISTS (
      SELECT 1 FROM unnest(pol.roles) AS papel
      WHERE papel IN ('authenticated', 'anon', 'public')
    );

  IF restantes IS NOT NULL THEN
    RAISE EXCEPTION 'BD-12: policies de escrita para usuario final restantes: %', restantes;
  END IF;
END $$;
