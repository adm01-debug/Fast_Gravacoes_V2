-- Security hardening: revoga acesso público à exec_sql(text).
--
-- Contexto: exec_sql é o helper do Supabase-MCP que executa SQL arbitrário com
-- SECURITY DEFINER (owner: postgres). O grant padrão de EXECUTE para PUBLIC
-- a expunha via PostgREST (/rest/v1/rpc/exec_sql) para qualquer portador da
-- anon key (pública por design) — bypass completo de RLS/RBAC
-- (leitura/escrita/DDL, inclusive em auth.users).
--
-- Aplicada out-of-band (via MCP) em 2026-09-05 e registrada aqui para que
-- todos os ambientes converjam ao mesmo estado. Idempotente por natureza.
REVOKE EXECUTE ON FUNCTION public.exec_sql(text) FROM PUBLIC, anon, authenticated;

-- Mesma postura para funções FUTURAS criadas em public por este role:
-- nunca expostas a anon/authenticated por padrão — grants são explícitos.
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE FROM authenticated;
