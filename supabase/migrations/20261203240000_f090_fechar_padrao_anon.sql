-- Etapa 090: objeto novo no schema public nao nasce mais liberado para o
-- visitante anonimo.
--
-- Medido em producao (03/12/2026) em pg_default_acl, schema public:
--   tabelas    anon=arwdDxtm  (ler, gravar, apagar, truncar, referenciar,
--                              trigger, manter)
--   funcoes    anon=X
--   sequencias anon=rwU
-- Ou seja: toda tabela, funcao ou sequencia criada a partir de agora nasce
-- acessivel ao visitante anonimo. Das 131 tabelas de public, as 131 respondem
-- a anon com privilegio de SELECT; a unica barreira entre o visitante e o dado
-- e a policy. Uma tabela nova publicada sem RLS fica aberta no instante em que
-- e criada.
--
-- Duas armadilhas medidas em ensaio (Postgres 16 descartavel):
--   1. Revogar so de `anon` nao fecha FUNCAO: toda funcao nasce com EXECUTE
--      implicito para PUBLIC (o `=X` da ACL), e `anon` herda dele. Continua
--      executavel mesmo sem grant explicito. A mesma licao da etapa 236.
--   2. `ALTER DEFAULT PRIVILEGES ... IN SCHEMA public` NAO alcanca esse
--      EXECUTE implicito (ele vem do comportamento nativo, nao do default
--      privilege). So o comando sem `IN SCHEMA` — que registra o padrao para o
--      banco inteiro — o remove de verdade. Conferido: funcao nova nasce com
--      `{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}`
--      e `has_function_privilege('anon', ...)` = false.
--
-- O que esta migration NAO faz, de proposito:
--   * nao mexe em privilegio de objeto existente (derrubaria a aplicacao);
--   * nao tira o padrao de `authenticated` — as telas dependem dele e a RLS
--     ja restringe por linha;
--   * nao tira o padrao de `service_role` — e a chave que roda DDL e rotinas.
-- Objeto novo que o visitante precise ler recebe GRANT explicito (a rota
-- get_public_tracking continua funcionando: o grant dela e no objeto, e
-- objeto existente nao e afetado).
--
-- Alcance: so o dono `postgres`, que e o dono das 131 tabelas de public.
-- `supabase_admin` tem padrao proprio (`anon=arwdDxt`, sem PUBLIC). Medido em
-- ensaio: ALTER DEFAULT PRIVILEGES FOR ROLE <outro dono> so funciona para
-- superusuario, e o `db push` conecta sem esse nivel — por isso esse dono nao
-- entra aqui. O padrao dele fica registrado como pendencia da etapa 090 e e
-- tratado pela conexao privilegiada, nao por esta migration.

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON FUNCTIONS FROM anon;

-- Fecha o EXECUTE implicito para PUBLIC nas funcoes novas (o `=X` da ACL).
ALTER DEFAULT PRIVILEGES FOR ROLE postgres
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- Reafirma o padrao de quem precisa executar funcao nova.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO service_role;
