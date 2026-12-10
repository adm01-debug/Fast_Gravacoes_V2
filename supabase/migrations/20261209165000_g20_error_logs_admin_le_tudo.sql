-- G20 (auditoria 2026-12-05) — "painel de erros do admin vazio".
--
-- O gravador de erro já carimba o `user_id` (src/lib/logger.ts) e a retenção de
-- 14 dias está viva (f029). O que sobrou é a leitura: a policy
-- "Elevated roles can view all error logs", reescrita pela f103 depois da f031
-- (admin curinga), cita só coordinator e manager. Quem tem apenas o papel
-- `admin` cai na policy "Users can view their own error logs" e vê só os
-- próprios erros — o painel de erros do administrador abre vazio.
--
-- Acrescenta `admin` à mesma condição; nenhuma outra permissão muda.
-- Idempotente (DROP POLICY IF EXISTS + CREATE), forward-only.

DO $g20$
BEGIN
  IF to_regclass('public.error_logs') IS NULL THEN
    RAISE NOTICE 'g20: public.error_logs nao existe, pulando';
    RETURN;
  END IF;

  DROP POLICY IF EXISTS "Elevated roles can view all error logs" ON public.error_logs;
  CREATE POLICY "Elevated roles can view all error logs"
    ON public.error_logs
    FOR SELECT
    TO authenticated
    USING (
      app_private.has_role((SELECT auth.uid()), 'admin'::public.app_role)
      OR app_private.has_role((SELECT auth.uid()), 'coordinator'::public.app_role)
      OR app_private.has_role((SELECT auth.uid()), 'manager'::public.app_role)
    );
END;
$g20$;
