-- Etapa 236: visitante anônimo não executa função do banco.
--
-- Medido em produção (03/12/2026): 40 funções SECURITY DEFINER do schema public
-- eram executáveis pelo papel anon. Chamada HTTP sem sessão recebia 200 —
-- POST /rest/v1/rpc/is_staff devolveu {false} para um visitante sem token.
-- Essas funções rodam com o privilégio do dono e incluem escrita de estoque
-- (update_inventory_stock, rollback_inventory_stock), expedição
-- (update_shipment_status, on_packaging_ready_create_shipment) e trilhas de
-- auditoria (log_role_changes, log_security_violation).
--
-- Duas camadas precisam cair, e revogar só a primeira não resolve:
--   1. o privilégio implícito PUBLIC ( =X na ACL ), herdado por anon;
--   2. o GRANT explícito a anon que a produção tem em cada função.
-- Medido: após só `REVOKE ... FROM PUBLIC`, a ACL da função em produção
-- continuava com `anon=X/owner` e has_function_privilege('anon') seguia true.
-- Por isso as duas revogações estão no mesmo laço.
--
-- authenticated e service_role continuam com EXECUTE: o app usa essas mesmas
-- RPCs logado (assign_packaging_task, record_packaging_defect,
-- update_shipment_status...). A única exceção é get_public_tracking, que a
-- página pública de rastreio chama sem sessão
-- (src/pages/PublicTrackingPage.tsx:89).
--
-- Revogar EXECUTE não afeta gatilhos: eles rodam como o dono da tabela, não
-- como quem dispara o evento. Provado num Postgres 16 descartável: gatilho
-- SECURITY DEFINER disparou normalmente com SET ROLE anon.

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT p.oid::regprocedure AS assinatura
        FROM pg_proc p
        WHERE p.pronamespace = 'public'::regnamespace
          AND p.proname <> 'get_public_tracking'
    LOOP
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC', r.assinatura);
        EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM anon', r.assinatura);
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated, service_role', r.assinatura);
    END LOOP;
END $$;
