-- Etapa 252 / achado em producao (03/12/2026): `public.verify_audit_chain`
-- existe em DUAS assinaturas -- `()` (migration 20260512180411) e
-- `(integer)` (migrations 20260421004919 e 20261121110000). O PostgREST nao
-- consegue escolher entre elas e devolve PGRST203 sem executar nada, entao a
-- verificacao de integridade da auditoria fica inacessivel por RPC.
--
-- A sobrecarga sem parametro e a antiga (criada antes da versao com `_limit`,
-- que recebe o GRANT de `authenticated`/`service_role`). Remove-la deixa uma
-- unica porta de entrada, que e a mesma que o script de regressao usa.

DROP FUNCTION IF EXISTS public.verify_audit_chain();
