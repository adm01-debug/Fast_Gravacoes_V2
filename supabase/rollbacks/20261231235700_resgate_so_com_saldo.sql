-- Desfaz 20261231235700_resgate_so_com_saldo: a tabela volta a aceitar gravacao
-- direta, as regras de resgate voltam as de 20261206090000_gam02 e
-- 20260512143602, e as funcoes novas deixam de existir.
--
-- ATENCAO: com isso o saldo deixa de ser conferido no banco (volta o furo que a
-- correcao fechou) e o premio com estoque -1 (sem limite) volta a ser recusado.
-- Roda sozinho: psql -v ON_ERROR_STOP=1 --single-transaction -f <este arquivo>
BEGIN;

DROP FUNCTION IF EXISTS public.decidir_resgate(uuid, text);
DROP FUNCTION IF EXISTS public.resgatar_recompensa(uuid);

DROP POLICY IF EXISTS "Coordenacao ve todos os resgates" ON public.reward_redemptions;
CREATE POLICY "Coordenacao ve todos os resgates"
  ON public.reward_redemptions FOR SELECT TO authenticated
  USING (
    public.has_role((SELECT auth.uid()), 'manager'::public.app_role)
    OR public.has_role((SELECT auth.uid()), 'coordinator'::public.app_role)
  );

DROP POLICY IF EXISTS "Users can create redemptions" ON public.reward_redemptions;
CREATE POLICY "Users can create redemptions"
  ON public.reward_redemptions FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Coordenacao aprova resgates" ON public.reward_redemptions;
CREATE POLICY "Coordenacao aprova resgates"
  ON public.reward_redemptions FOR UPDATE TO authenticated
  USING (
    public.has_role((SELECT auth.uid()), 'manager'::public.app_role)
    OR public.has_role((SELECT auth.uid()), 'coordinator'::public.app_role)
  )
  WITH CHECK (
    public.has_role((SELECT auth.uid()), 'manager'::public.app_role)
    OR public.has_role((SELECT auth.uid()), 'coordinator'::public.app_role)
  );

GRANT SELECT, INSERT, UPDATE ON public.reward_redemptions TO authenticated;

COMMIT;
