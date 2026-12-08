-- Etapa 094 x regeneracao de RLS: as policies do balde `tpm_signatures`.
--
-- `20261204094000` removeu as quatro policies do balde `tpm_signatures` porque,
-- no banco do ambiente daquela auditoria, o balde nao existia. Duas delas
-- voltaram em `20261204100000_f184_190_rls_subselect.sql` (regeneracao de RLS)
-- apontando para `tpm-signatures`, com hifen: nome que nenhuma migration cria
-- -- `20260508125605` registra o balde como `tpm_signatures`, com underline --
-- e que nenhum arquivo de `src/` ou edge function usa. Era a mesma policy morta
-- ressuscitada com o balde errado.
--
-- Esta migration fecha as duas pontas:
--   1. remove as duas policies com o nome de balde que nao existe;
--   2. se o balde `tpm_signatures` existir de fato, recria as quatro policies
--      com o nome certo, para o balde nunca ficar sem regra. Sem balde, nada e
--      criado -- o caso que a etapa 094 descreveu, e policies de balde
--      inexistente sao so ruido na tabela de policies.

BEGIN;

DROP POLICY IF EXISTS "Owners and staff can delete tpm_signatures" ON storage.objects;
DROP POLICY IF EXISTS "Owners and staff can update tpm_signatures" ON storage.objects;

DO $mig$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'tpm_signatures') THEN
    RAISE NOTICE 'f094: balde tpm_signatures nao existe; policies do nome errado removidas';
    RETURN;
  END IF;

  EXECUTE 'DROP POLICY IF EXISTS "Owner or staff view tpm signatures" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "Owner or staff view tpm signatures" ON storage.objects
      AS PERMISSIVE FOR SELECT TO authenticated
      USING (
        bucket_id = 'tpm_signatures'
        AND public.has_any_active_role()
        AND (
          owner = (SELECT auth.uid())
          OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
          OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
          OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)
          OR app_private.has_role((SELECT auth.uid()), 'admin'::app_role)
        )
      )
  $p$;

  EXECUTE 'DROP POLICY IF EXISTS "Active roles can upload own tpm signatures" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "Active roles can upload own tpm signatures" ON storage.objects
      AS PERMISSIVE FOR INSERT TO authenticated
      WITH CHECK (
        bucket_id = 'tpm_signatures'
        AND public.has_any_active_role()
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
      )
  $p$;

  EXECUTE 'DROP POLICY IF EXISTS "Owners and staff can update tpm_signatures" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "Owners and staff can update tpm_signatures" ON storage.objects
      AS PERMISSIVE FOR UPDATE TO authenticated
      USING (bucket_id = 'tpm_signatures' AND ((SELECT auth.uid()) = owner
        OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
        OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)))
      WITH CHECK (bucket_id = 'tpm_signatures' AND ((SELECT auth.uid()) = owner
        OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
        OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)))
  $p$;

  EXECUTE 'DROP POLICY IF EXISTS "Owners and staff can delete tpm_signatures" ON storage.objects';
  EXECUTE $p$
    CREATE POLICY "Owners and staff can delete tpm_signatures" ON storage.objects
      AS PERMISSIVE FOR DELETE TO authenticated
      USING (bucket_id = 'tpm_signatures' AND ((SELECT auth.uid()) = owner
        OR app_private.has_role((SELECT auth.uid()), 'coordinator'::app_role)
        OR app_private.has_role((SELECT auth.uid()), 'manager'::app_role)))
  $p$;
END
$mig$;

COMMIT;