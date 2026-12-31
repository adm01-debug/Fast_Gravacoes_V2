-- VOLTA de 20261230130000_eventos_publicar_so_servico.sql
--
-- O que aquela migration fez: tirou execute de eventos_publicar de PUBLIC, anon e
-- authenticated, deixando so service_role.
--
-- Aqui NAO se devolve execute ao app de proposito: a migration so alinhou a ACL ao
-- que producao ja tinha. Medido em 31/12/2026, a ACL real e
--   eventos_publicar = postgres=X/postgres, service_role=X/postgres
-- ou seja, a funcao ja era so-servico antes da migration entrar. Devolver execute
-- a authenticated reabriria o barramento a qualquer pessoa logada publicar evento
-- em nome do sistema -- defeito que nao existe hoje. A volta reafirma o mesmo
-- estado, entao rodar desfazer e aplicar de novo nao muda nada e nao abre nada.
REVOKE ALL ON FUNCTION public.eventos_publicar(text, text, jsonb, jsonb, text, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eventos_publicar(text, text, jsonb, jsonb, text, integer)
  TO service_role;
