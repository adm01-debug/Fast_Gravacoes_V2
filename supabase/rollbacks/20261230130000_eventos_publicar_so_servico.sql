-- Volta da 20261230130000 (barramento: publicar e do servico).
-- Fica fora de supabase/migrations para nunca ser aplicada em fila.
-- Desfazer FECHADO: quem usa o app nunca chama eventos_publicar direto (diz o
-- cabecalho da propria 20261230130000), entao voltar nao reabre a publicacao.
-- Revoke leva public, anon E authenticated; o EXECUTE fica so com service_role,
-- que e quem publica pelas edges e pelas funcoes security definer.

BEGIN;

revoke all on function public.eventos_publicar(text, text, jsonb, jsonb, text, int) from public, anon, authenticated;
grant execute on function public.eventos_publicar(text, text, jsonb, jsonb, text, int) to service_role;

COMMIT;
