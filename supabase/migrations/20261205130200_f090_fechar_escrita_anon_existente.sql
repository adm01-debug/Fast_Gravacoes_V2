-- F090 -- fechar escrita anonima nas tabelas que JA EXISTEM em public.
--
-- Causa: a migration 20261203240000_f090_fechar_padrao_anon.sql mexeu apenas em
-- ALTER DEFAULT PRIVILEGES, e ela mesma declara (linhas 26-33) que nao toca
-- privilegio de objeto existente. Resultado medido: `anon` continua com
-- INSERT/SELECT/UPDATE/DELETE/TRUNCATE nas 131 tabelas de public -- qualquer
-- pessoa com a chave publica do site (que vai no bundle, e publica) podia
-- apagar ou reescrever dados chamando a API REST direto, sem login.
--
-- O que esta migration faz: revoga de `anon` a ESCRITA em todas as tabelas de
-- public. Leitura fica de pe onde o grant existe, para nao derrubar tela
-- publica (a RLS continua filtrando por linha). `authenticated` e
-- `service_role` nao sao tocados -- as telas dependem deles.
--
-- Nao ha funcao de negocio que dependa de escrita anonima: escritas publicas do
-- app (csp-report, security-alert, approve-password-reset) passam por Edge
-- Function com service_role, que e outro papel.
--
-- TRUNCATE sai de `anon` e de `authenticated`: nenhuma tela trunca tabela, e e
-- comando destrutivo sem RLS (a policy nao se aplica a TRUNCATE).
--
-- Idempotente: REVOKE de privilegio inexistente e no-op.

BEGIN;

DO $$
DECLARE
  v_tabelas int := 0;
BEGIN
  SELECT count(*) INTO v_tabelas
    FROM information_schema.tables
   WHERE table_schema = 'public' AND table_type = 'BASE TABLE';

  EXECUTE 'REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon';
  EXECUTE 'REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon';
  EXECUTE 'REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM authenticated';

  RAISE NOTICE 'F090: escrita anonima revogada em % tabelas de public.', v_tabelas;
END $$;

-- Conferencia: se sobrar escrita anonima, avisa em vez de passar calado.
DO $$
DECLARE
  v_sobra text;
BEGIN
  SELECT string_agg(c.relname || '=[' || c_priv.privilege_type || ']', ', ')
    INTO v_sobra
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN LATERAL (VALUES ('INSERT'), ('UPDATE'), ('DELETE')) AS c_priv(privilege_type)
   WHERE n.nspname = 'public'
     AND c.relkind = 'r'
     AND has_table_privilege('anon', c.oid, c_priv.privilege_type);

  IF v_sobra IS NOT NULL THEN
    RAISE WARNING 'F090: anon ainda escreve em: %', v_sobra;
  ELSE
    RAISE NOTICE 'F090: nenhuma escrita anonima restante.';
  END IF;
END $$;

COMMIT;
