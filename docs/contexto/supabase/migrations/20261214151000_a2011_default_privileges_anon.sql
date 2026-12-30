-- A.20.11 / A.20.59 / A.20.90 (BD-11): os default privileges do role postgres em public
-- davam arwdDxtm a anon em toda tabela nova. Toda tabela deste projeto recebe GRANT
-- explícito na própria migration; o default só servia para expor tabela futura ao papel
-- não autenticado. Revogar aqui não altera tabela existente nem authenticated.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon
