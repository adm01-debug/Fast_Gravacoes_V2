-- ============================================================================
-- BD-12 (etapas 218..223): trilhas de auditoria só aceitam escrita do servidor
-- ============================================================================
-- Problema: as 6 tabelas de trilha tinham a policy `Users can insert own log
-- entries` (FOR INSERT TO authenticated), então qualquer usuário logado inseria
-- linhas direto — forjando ou apagando rastro de segurança. O caminho correto já
-- existe e é o usado pelas funções de servidor: service_role (que ignora RLS).
--
-- 218 security_events     219 login_audit        220 geo_blocking_logs
-- 221 query_telemetry     222 rate_limit_logs    223 tpm_notification_logs
--
-- O navegador não perde nenhum registro: cada trilha que era escrita no cliente
-- passou a ser registrada pela edge function `security-alert` (service role):
--   useSecurityEvents.logSecurityEvent, ElectronicSignatureDialog,
--   ReauthContext, useTPMNotifications (teste de notificação),
--   check-login-lockout (geo bloqueado).
-- SELECT de cada tabela fica intacto — as telas continuam lendo normalmente.
--
-- Idempotente: DROP POLICY IF EXISTS + to_regclass (tabela pode não existir em
-- ambientes antigos).
-- ============================================================================

DO $$
DECLARE
  t text;
  r record;
  tabelas text[] := ARRAY[
    'security_events',
    'login_audit',
    'geo_blocking_logs',
    'query_telemetry',
    'rate_limit_logs',
    'tpm_notification_logs'
  ];
BEGIN
  FOREACH t IN ARRAY tabelas LOOP
    IF to_regclass('public.' || t) IS NULL THEN
      RAISE NOTICE 'BD-12: tabela % inexistente, pulando', t;
      CONTINUE;
    END IF;

    IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = ('public.' || t)::regclass) THEN
      RAISE NOTICE 'BD-12: % sem RLS, pulando', t;
      CONTINUE;
    END IF;

    EXECUTE format('DROP POLICY IF EXISTS "Users can insert own log entries" ON public.%I', t);
    EXECUTE format('DROP POLICY IF EXISTS "Users can insert own security events" ON public.%I', t);

    -- service_role é o único escritor legítimo das trilhas. Garante INSERT mesmo
    -- que um REVOKE anterior tenha tirado o privilégio.
    EXECUTE format('GRANT INSERT ON public.%I TO service_role', t);
    EXECUTE format('GRANT INSERT ON public.%I TO postgres', t);

    -- Trilhas usam coluna identity/serial: o escritor de serviço precisa da sequência.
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

    -- Nenhuma policy INSERT para usuário final; com RLS ligado e sem policy,
    -- INSERT por `authenticated`/`anon` é negado pelo banco.
    IF EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = t AND cmd IN ('INSERT', 'ALL')
    ) THEN
      RAISE EXCEPTION 'BD-12: % ainda tem policy de INSERT/ALL para usuário final', t;
    END IF;
  END LOOP;
END
$$;

COMMENT ON TABLE public.security_events IS
  'Trilha de segurança (BD-12/218). Escrita exclusiva do servidor via edge function security-alert; SELECT conforme policies existentes.';

-- Prova (PG 16 descartavel, /tmp/pg218_$$, 2026-12-04):
--   ANTES  usuario logado (SET ROLE authenticated) INSERT security_events -> id 1
--          login_audit -> id 1, query_telemetry -> id 1, rate_limit_logs -> id 1,
--          tpm_notification_logs -> id 1  (linhas forjadas entram);
--          geo_blocking_logs recusou porque o fixture nao tem a policy ALL ampla
--          que a producao tinha -- a migration a derruba igual.
--   DEPOIS security_events -> "new row violates row-level security policy for table
--          security_events" (idem login_audit, geo_blocking_logs);
--          SELECT do usuario continua devolvendo 1 linha (leitura preservada);
--          service_role grava security_events id 3, geo_blocking_logs id 3,
--          tpm_notification_logs id 2;
--          pg_policies sem nenhuma policy INSERT/ALL nas 6 tabelas (0 rows);
--          segunda execucao da migration: 0 erros (idempotente).
