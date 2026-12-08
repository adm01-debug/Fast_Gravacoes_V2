-- ============================================================================
-- STO-02 ? evidencias de producao visiveis para a equipe
-- ============================================================================
-- Problema: a policy de SELECT de `production-photos` (20260712231328) libera
-- a leitura so para quem subiu o arquivo (`owner = auth.uid()`) ou para
-- coordinator/manager/admin. Quem produz a evidencia e o operador, e ele NAO
-- estava na lista: uma foto tirada pelo operador A nao abria para o operador B
-- nem para outro coordenador conferindo o lote. Na pratica a tela de evidencias
-- ficava vazia para quase todo mundo.
--
-- A evidencia de producao e prova do lote, nao arquivo pessoal: todo perfil com
-- papel ativo (`has_any_active_role`) le o balde inteiro. Escrita continua presa
-- ao dono (`Active roles can upload own production photos`) ? cada um so
-- publica/apaga o que subiu.
--
-- Idempotente: DROP POLICY IF EXISTS + CREATE.
-- Rollback:
--   DROP POLICY IF EXISTS "Active roles can view production photos" ON storage.objects;
--   CREATE POLICY "Owner or staff can view production photos" ... (ver 20260712231328)
-- ============================================================================

DROP POLICY IF EXISTS "Owner or staff can view production photos" ON storage.objects;
DROP POLICY IF EXISTS "Active roles can view production photos" ON storage.objects;

CREATE POLICY "Active roles can view production photos"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'production-photos'
    AND public.has_any_active_role()
  );
