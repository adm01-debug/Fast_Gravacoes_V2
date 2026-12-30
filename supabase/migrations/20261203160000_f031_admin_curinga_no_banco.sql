-- Etapa 031: o banco passa a reconhecer o papel `admin` como curinga, como o
-- app já faz (ProtectedRoute.tsx:147-150, useRBAC.tsx:185, AuthProvider.tsx:477).
--
-- Hoje as 16 policies de jobs, audit_log, role_permissions, blocked_ips,
-- ip_allowlist e rate_limit_settings citam apenas coordinator/manager. Existe
-- em produção um usuário cujo único papel ativo é {admin} — ele é barrado pelo
-- banco em todas essas tabelas enquanto a interface lhe mostra o sistema
-- inteiro. A PR #256 (banco autoritativo) foi mergeada mas não cobriu isto.
--
-- `Deny all changes to audit logs` fica de fora de propósito: a trilha de
-- auditoria é imutável para todo mundo, inclusive admin (etapa 091).
--
-- A condição existente é preservada ao pé da letra e `admin` é acrescentado na
-- frente; nenhuma outra permissão muda de comportamento.

DO $$
DECLARE
    r RECORD;
    alvo text[] := ARRAY['jobs','audit_log','role_permissions','blocked_ips','ip_allowlist','rate_limit_settings'];
    nova_qual text;
    nova_check text;
BEGIN
    FOR r IN
        SELECT schemaname, tablename, policyname, qual, with_check
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = ANY(alvo)
          AND policyname <> 'Deny all changes to audit logs'
          AND COALESCE(qual, with_check) IS NOT NULL
          AND COALESCE(qual, with_check) NOT LIKE '%''admin''::app_role%'
          -- policy que já libera todo usuário autenticado não precisa do
          -- curinga e deve ficar intocada
          AND COALESCE(qual, with_check) NOT IN ('true', 'false')
    LOOP
        nova_qual  := CASE WHEN r.qual IS NULL THEN NULL
            ELSE format('(app_private.has_role(( SELECT auth.uid() AS uid), ''admin''::app_role) OR %s)', r.qual) END;
        nova_check := CASE WHEN r.with_check IS NULL THEN NULL
            ELSE format('(app_private.has_role(( SELECT auth.uid() AS uid), ''admin''::app_role) OR %s)', r.with_check) END;

        EXECUTE format(
            'ALTER POLICY %I ON %I.%I%s%s',
            r.policyname, r.schemaname, r.tablename,
            CASE WHEN nova_qual  IS NULL THEN '' ELSE ' USING (' || nova_qual || ')' END,
            CASE WHEN nova_check IS NULL THEN '' ELSE ' WITH CHECK (' || nova_check || ')' END
        );
    END LOOP;
END $$;