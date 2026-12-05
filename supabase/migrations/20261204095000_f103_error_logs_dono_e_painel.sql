-- ---------------------------------------------------------------------------
-- Etapa 103 (BD-14) - o painel de monitoramento nunca mostrava um erro.
--
-- `public.error_logs` tinha a policy de leitura "Users can view their own error
-- logs" (`USING auth.uid() = user_id`), mas o logger do aplicativo gravava
-- todas as linhas sem `user_id`. Resultado: 2,3 milhoes de linhas e nenhuma
-- legivel pela interface - nem pelo dono do erro, nem pelo painel de
-- monitoramento.
--
-- O front passa a preencher `user_id` (src/lib/logger.ts). Aqui:
--   1. papel elevado (coordenador/gerente) le a trilha inteira, que e o que o
--      painel de monitoramento precisa;
--   2. indice em `user_id`, que sustentava a policy sem nenhum indice.
--
-- `user_id` continua nullable de proposito: erro antes do login nao tem dono e
-- nao pode ser descartado.
-- ---------------------------------------------------------------------------

DO $f103$
BEGIN
  IF to_regclass('public.error_logs') IS NULL THEN
    RAISE NOTICE 'etapa 103: public.error_logs nao existe, pulando';
    RETURN;
  END IF;

  DROP POLICY IF EXISTS "Elevated roles can view all error logs" ON public.error_logs;
  CREATE POLICY "Elevated roles can view all error logs"
    ON public.error_logs
    FOR SELECT
    TO authenticated
    USING (
      app_private.has_role((SELECT auth.uid()), 'coordinator'::app_private.app_role)
      OR app_private.has_role((SELECT auth.uid()), 'manager'::app_private.app_role)
    );
END;
$f103$;

CREATE INDEX IF NOT EXISTS idx_error_logs_user_id ON public.error_logs (user_id);