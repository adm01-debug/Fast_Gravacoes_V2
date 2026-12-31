-- Volta da 20261230130000. Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Repoe a publicacao do barramento a todos os papeis, como estava em 30/12/2026.
-- ATENCAO: voltar isto reabre a publicacao de evento por quem usa o app.

BEGIN;

revoke all on function public.eventos_publicar(text, text, jsonb, jsonb, text, integer) from service_role;
grant execute on function public.eventos_publicar(text, text, jsonb, jsonb, text, integer) to public, anon, authenticated;

COMMIT;
