-- Desfaz 20261230130000_eventos_publicar_so_servico.
--
-- Em producao a funcao ja era fechada desde 20261230140000 (revoke de public, anon
-- e authenticated, execute so para service_role). A correcao apenas repete o
-- mesmo revoke com a assinatura escrita por extenso (integer = int), para que a
-- entrega nao dependa de saber em que ordem as duas chegaram.
--
-- Por isso este desfazer devolve exatamente o estado anterior: fechado para o
-- app, aberto so para o servico. Nao ha o que reabrir.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

REVOKE ALL ON FUNCTION public.eventos_publicar(text, text, jsonb, jsonb, text, integer)
  FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.eventos_publicar(text, text, jsonb, jsonb, text, integer)
  TO service_role;

COMMIT;
