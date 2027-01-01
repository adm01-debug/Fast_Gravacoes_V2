-- Volta da 20261230150000 (E152): telefone do perfil volta a ser lido direto da tabela.
-- Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Devolve o estado anterior para authenticated: profiles.phone acessivel por
-- SELECT de tabela, sem a visao profiles_com_telefone e sem is_staff_gestor().
-- anon NAO recebe SELECT em profiles.
\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';

-- A visao depende de is_staff_gestor(); sai primeiro para a funcao poder sair.
DROP VIEW IF EXISTS public.profiles_com_telefone;

-- Sem isso, DROP FUNCTION falha porque a visao ainda existia no momento do drop;
-- depois de DROP VIEW acima, a funcao ja esta livre.
DROP FUNCTION IF EXISTS public.is_staff_gestor();

-- O REVOKE por coluna da ida nao tem efeito enquanto houver GRANT de SELECT de
-- tabela, entao basta devolver o GRANT de tabela para a equipe logada.
-- anon segue sem SELECT em public.profiles (estado deixado pela ida): quem nao
-- entrou nao recebe leitura de perfil de volta no desfazer.
GRANT SELECT ON public.profiles TO authenticated;
REVOKE SELECT ON public.profiles FROM anon;

COMMIT;