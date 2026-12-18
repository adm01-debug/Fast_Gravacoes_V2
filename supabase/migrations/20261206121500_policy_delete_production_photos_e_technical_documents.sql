-- Policies de DELETE em storage.objects para production-photos e
-- technical-documents.
--
-- Defeito corrigido: as telas que oferecem "remover" nunca conseguiram apagar
-- o objeto. storage.objects tem 16 policies (docs/contexto/supabase/
-- policies.md:329-344) e DELETE existe so para execution-evidence,
-- tpm-evidences e tpm_signatures, as tres criadas juntas em
-- 20260522195454:92,100,108. Para fotos (20260412121530,
-- 20260713122454) e documentos a policy de DELETE foi derrubada sem
-- substituicao, logo a foto errada e o documento sigiloso seguem no balde
-- privado depois de a tela dizer "removido", e o espaco pago so cresce.
--
-- Mesmo escopo das tres que ja existem: dono do objeto, coordinator ou
-- manager. Nada para anon. has_role vem de app_private porque a
-- 20261127120000 revogou EXECUTE de public.has_role para authenticated — uma
-- policy que chamasse a funcao do schema publico levantaria "permission
-- denied for function has_role" e barraria a remocao de novo.
--
-- Forward-only e idempotente (DROP ... IF EXISTS antes de cada CREATE).

-- A 20260412120237 e a 20260412121642 recriaram as policies de DELETE
-- "Coordinators can delete ..." chamando has_role sem schema
-- (= public.has_role). Producao nao tem nenhuma das duas (policies.md:329-344),
-- mas se existirem em algum ambiente o DELETE aborta ao avaliar a funcao sem
-- EXECUTE: saem do caminho antes das policies novas.
DROP POLICY IF EXISTS "Coordinators can delete production photos" ON storage.objects;
DROP POLICY IF EXISTS "Coordinators can delete technical documents" ON storage.objects;

DROP POLICY IF EXISTS "Owners and staff can delete production-photos" ON storage.objects;
CREATE POLICY "Owners and staff can delete production-photos"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'production-photos'
    AND (
      owner = auth.uid()
      OR app_private.has_role(auth.uid(), 'coordinator'::app_role)
      OR app_private.has_role(auth.uid(), 'manager'::app_role)
    )
  );

DROP POLICY IF EXISTS "Owners and staff can delete technical-documents" ON storage.objects;
CREATE POLICY "Owners and staff can delete technical-documents"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'technical-documents'
    AND (
      owner = auth.uid()
      OR app_private.has_role(auth.uid(), 'coordinator'::app_role)
      OR app_private.has_role(auth.uid(), 'manager'::app_role)
    )
  );
