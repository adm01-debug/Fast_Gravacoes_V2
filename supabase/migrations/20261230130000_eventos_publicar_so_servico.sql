-- Barramento: publicar e do servico (alinha o Fast ao modelo do kit 0.20.3).
--
-- Quem usa o app nunca chama `eventos_publicar` direto: a publicacao acontece por
-- funcao `security definer` do sistema ou pelas edges, com o papel de servico.
-- O Fast ainda nao tem funcao que publique nem destino cadastrado. Idempotente.
revoke all on function public.eventos_publicar(text, text, jsonb, jsonb, text, integer) from public, anon, authenticated;
grant execute on function public.eventos_publicar(text, text, jsonb, jsonb, text, integer) to service_role;
