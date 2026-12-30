-- Corrige o gatilho de auditoria de perfil, que quebrava QUALQUER UPDATE de
-- full_name/avatar_url em public.profiles (renomear usuario/operador e trocar
-- avatar estavam impossiveis em producao).
--
-- Causa raiz: supabase/migrations/20251214122654_b50cd4de-c88a-47aa-9bed-83d063b0a227.sql
-- criou public.operator_status_audit com a forma de trilha de STATUS de
-- operador (operator_id, operator_name, action CHECK IN
-- ('activated','deactivated','removed'), performed_by NOT NULL,
-- performed_by_name, reason). Depois,
-- supabase/migrations/20260512174926_9fee57af-9530-4437-9d86-70fd070cc87e.sql:45
-- rodou `CREATE TABLE IF NOT EXISTS public.operator_status_audit` com OUTRA
-- forma (previous_data, new_data, changed_by) — no-op, porque a tabela ja
-- existia — e na linha 72 definiu audit_profile_change gravando nessas colunas
-- que nunca passaram a existir. Como tr_audit_profile_change e AFTER UPDATE em
-- public.profiles, todo UPDATE de nome ou avatar abortava com 42703.
--
-- Por que NAO consertar gravando em operator_status_audit: nao existe valor de
-- `action` que descreva troca de nome/avatar (o CHECK aceita so
-- activated/deactivated/removed), e `performed_by` e NOT NULL enquanto
-- auth.uid() e NULL em contexto de servico. Gravar ali exigiria inventar dado
-- numa tabela que a tela OperatorAuditHistory (src/features/production/hooks/
-- useOperatorAudit.ts) le como trilha de status — poluiria o historico do dono
-- com registros falsos.
--
-- Redesenho, pelo precedente de
-- supabase/migrations/20261121110000_fix_audit_triggers_old_values.sql
-- (que redirecionou o gatilho quebrado para a tabela que modela a coisa):
-- a mudanca de campo de perfil passa a ser gravada em public.audit_log, que
-- tem entity_type/entity_id/action/old_data/new_data/changed_fields, aceita
-- action='UPDATE' no audit_log_action_check, admite actor_id NULL (sem
-- fallback inventado) e ja aparece na trilha do front (AuditTrailPage /
-- useAuditTrail). entity_type='profiles' segue a convencao de
-- audit_trigger_func, que usa TG_TABLE_NAME.
--
-- SECURITY DEFINER e obrigatorio: a policy "Deny all changes to audit logs"
-- (ALL, roles public, USING false, WITH CHECK false) barra qualquer INSERT em
-- audit_log feito como o usuario que fez o UPDATE. E o mesmo motivo pelo qual
-- audit_trigger_func e definer. hash/previous_hash NAO sao preenchidos aqui: o
-- gatilho BEFORE INSERT tr_audit_log_hashing (process_audit_log_hashing)
-- encadeia o hash no formato que verify_audit_chain confere.
CREATE OR REPLACE FUNCTION public.audit_profile_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    _actor_id UUID := auth.uid();
    _actor_email TEXT;
    _changed TEXT[] := ARRAY[]::TEXT[];
BEGIN
    IF OLD.full_name IS DISTINCT FROM NEW.full_name THEN
        _changed := array_append(_changed, 'full_name');
    END IF;
    IF OLD.avatar_url IS DISTINCT FROM NEW.avatar_url THEN
        _changed := array_append(_changed, 'avatar_url');
    END IF;

    IF cardinality(_changed) = 0 THEN
        RETURN NEW;
    END IF;

    IF _actor_id IS NOT NULL THEN
        SELECT email INTO _actor_email FROM auth.users WHERE id = _actor_id LIMIT 1;
    END IF;

    INSERT INTO public.audit_log (
        entity_type, entity_id, action, actor_id, actor_email,
        old_data, new_data, changed_fields
    ) VALUES (
        'profiles',
        NEW.id::text,
        'UPDATE',
        _actor_id,
        _actor_email,
        jsonb_build_object('full_name', OLD.full_name, 'avatar_url', OLD.avatar_url),
        jsonb_build_object('full_name', NEW.full_name, 'avatar_url', NEW.avatar_url),
        _changed
    );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_audit_profile_change ON public.profiles;
CREATE TRIGGER tr_audit_profile_change
AFTER UPDATE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.audit_profile_change();

-- Revoga acesso publico por seguranca (padrao das migrations de fix).
REVOKE EXECUTE ON FUNCTION public.audit_profile_change() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.audit_profile_change() TO authenticated, service_role;
