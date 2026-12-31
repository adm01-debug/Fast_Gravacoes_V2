-- Volta da 20261230130000 (barramento: publicar e do servico).
-- Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Repoe o estado que a 20261230120000_barramento_de_eventos.sql:307-314 deixou:
-- EXECUTE para authenticated e service_role; public e anon continuam sem.
-- (A versao anterior deste desfazer reabria para public e anon e tirava o
-- service_role, que precisa publicar.)

BEGIN;

revoke all on function public.eventos_publicar(text, text, jsonb, jsonb, text, int) from public, anon, authenticated;
grant execute on function public.eventos_publicar(text, text, jsonb, jsonb, text, int) to authenticated, service_role;

COMMIT;
