-- Etapa 025 (correcao): get_public_tracking passou a registrar cada consulta
-- em rate_limit_logs, mas continuou marcada STABLE. Medido em producao logo
-- apos aplicar: a chamada anonima devolvia HTTP 405 / SQLSTATE 25006
-- "cannot execute INSERT in a read-only transaction" — ou seja, o rastreio
-- publico parou de responder para todo mundo.
--
-- STABLE permitiria leitura constante dentro da mesma consulta, o que nao
-- vale para uma funcao que grava. VOLATILE e a marca correta para funcao com
-- efeito colateral; SECURITY DEFINER e search_path fixo continuam iguais.

ALTER FUNCTION public.get_public_tracking(uuid, text, text, inet) VOLATILE;

COMMENT ON FUNCTION public.get_public_tracking(uuid, text, text, inet) IS
'Rastreio publico (etapa 025). Exige p_order_number e p_confirmacao (4 ultimas posicoes do id, ou o codigo de rastreio). Limita a 60 buscas por IP a cada 10 min e registra cada consulta em rate_limit_logs — por isso e VOLATILE. Nao expoe cliente, custo, notas, operador, tecnica nem lotes.';
