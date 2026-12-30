-- ============================================================================
-- GAM-02 ? aprovacao/rejeicao do resgate de recompensa (A.8.63)
-- ============================================================================
-- Problema: o operador pede o resgate (`resgatar_recompensa`, GAM-01) e ele
-- nasce com status 'pending', mas nao existia tela nem permissao para ninguem
-- aprovar: `reward_redemptions` so tinha policy de INSERT e SELECT do proprio
-- usuario. O pedido ficava pendente para sempre e o saldo do operador ficava
-- travado (o saldo desconta tudo que nao esta 'cancelled').
--
-- Aqui entra a policy de UPDATE para admin/coordenador (mesmo helper
-- `has_role` usado no resto do banco), e a tela em GamificationPage.
--
-- Idempotente (DROP POLICY IF EXISTS + CREATE). Rollback:
--   DROP POLICY IF EXISTS "Coordenacao aprova resgates" ON public.reward_redemptions;
-- ============================================================================

drop policy if exists "Coordenacao aprova resgates" on public.reward_redemptions;

create policy "Coordenacao aprova resgates"
on public.reward_redemptions
for update
to authenticated
using (
  public.has_role((select auth.uid()), 'manager'::public.app_role)
  or public.has_role((select auth.uid()), 'coordinator'::public.app_role)
)
with check (
  public.has_role((select auth.uid()), 'manager'::public.app_role)
  or public.has_role((select auth.uid()), 'coordinator'::public.app_role)
);

-- A lista de resgates pendentes precisa que a coordenacao leia os pedidos de
-- todos os operadores (hoje a policy de SELECT so libera a propria linha).
drop policy if exists "Coordenacao ve todos os resgates" on public.reward_redemptions;

create policy "Coordenacao ve todos os resgates"
on public.reward_redemptions
for select
to authenticated
using (
  public.has_role((select auth.uid()), 'manager'::public.app_role)
  or public.has_role((select auth.uid()), 'coordinator'::public.app_role)
);
