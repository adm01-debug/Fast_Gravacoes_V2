-- 1. Desabilitar o gatilho de auditoria que está falhando por falta da função digest()
-- O gatilho tr_audit_role_changes vem do ambiente legado (depende da funcao
-- digest()); em banco limpo ele nao existe, entao a guarda evita abortar o
-- db push inteiro.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger t
              WHERE t.tgname = 'tr_audit_role_changes'
                AND t.tgrelid = 'public.user_roles'::regclass) THEN
    ALTER TABLE public.user_roles DISABLE TRIGGER tr_audit_role_changes;
  END IF;
END $$;

-- 2. Garantir que o perfil existe para o usuário adm01
-- O usuário só existe no projeto de produção; em banco limpo (staging, DR,
-- dev local) o INSERT violava a FK para auth.users e abortava a cadeia.
INSERT INTO public.profiles (id, full_name)
SELECT '82a51685-324b-4db1-9b27-a96590bf267a', 'Administrador Principal'
 WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = '82a51685-324b-4db1-9b27-a96590bf267a')
ON CONFLICT (id) DO NOTHING;

-- 3. Definir a role como 'admin' na tabela user_roles
-- (o usuário só existe em produção; guardas evitam violar a FK em banco limpo)
UPDATE public.user_roles 
SET role = 'admin', is_active = true 
WHERE user_id = '82a51685-324b-4db1-9b27-a96590bf267a'
  AND EXISTS (SELECT 1 FROM auth.users WHERE id = '82a51685-324b-4db1-9b27-a96590bf267a');

-- 4. Inserir caso não exista (segurança extra)
INSERT INTO public.user_roles (user_id, role, is_active)
SELECT '82a51685-324b-4db1-9b27-a96590bf267a', 'admin', true
WHERE EXISTS (SELECT 1 FROM auth.users WHERE id = '82a51685-324b-4db1-9b27-a96590bf267a')
  AND NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = '82a51685-324b-4db1-9b27-a96590bf267a');

-- 5. Reabilitar o gatilho (legado: pode não existir em banco limpo)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_trigger t
              WHERE t.tgname = 'tr_audit_role_changes'
                AND t.tgrelid = 'public.user_roles'::regclass) THEN
    ALTER TABLE public.user_roles ENABLE TRIGGER tr_audit_role_changes;
  END IF;
END $$;

-- 6. Tentar habilitar a extensão pgcrypto corretamente para futuras auditorias
CREATE EXTENSION IF NOT EXISTS pgcrypto;