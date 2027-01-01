-- Volta da 20261231235700: repoe regras, permissoes e a funcao como estavam em 27/12/2026.
BEGIN;
SET LOCAL lock_timeout = '5s';
-- Permissoes como estavam em producao em 27/12/2026 (relacl lido: anon com SELECT, authenticated
-- com SELECT/INSERT/UPDATE/DELETE; anon NUNCA teve escrita nesta tabela).
REVOKE ALL ON public.reward_redemptions FROM PUBLIC, anon, authenticated;
REVOKE TRUNCATE ON public.reward_redemptions FROM anon, authenticated;
GRANT SELECT ON public.reward_redemptions TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.reward_redemptions TO authenticated;
DROP POLICY IF EXISTS "Users can create redemptions" ON public.reward_redemptions;
CREATE POLICY "Users can create redemptions" ON public.reward_redemptions FOR INSERT WITH CHECK ((SELECT auth.uid()) = user_id);
DROP POLICY IF EXISTS "Coordenacao aprova resgates" ON public.reward_redemptions;
CREATE POLICY "Coordenacao aprova resgates" ON public.reward_redemptions FOR UPDATE TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'manager'::public.app_role) OR public.has_role((SELECT auth.uid()), 'coordinator'::public.app_role))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'manager'::public.app_role) OR public.has_role((SELECT auth.uid()), 'coordinator'::public.app_role));

CREATE OR REPLACE FUNCTION public.resgatar_recompensa(p_reward_id uuid)
 RETURNS TABLE(id uuid, points_spent integer, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_custo   integer;
  v_estoque integer;
  v_saldo   bigint;
  v_id      uuid;
begin
  if v_user_id is null then
    raise exception 'Precisa estar logado para resgatar.' using errcode = '42501';
  end if;

  -- Trava o premio antes de ler custo/estoque: impede que duas sessoes com
  -- estoque 1 levem as duas.
  select cost_points, coalesce(stock, 0)
    into v_custo, v_estoque
    from public.gamification_rewards
   where id = p_reward_id
   for update;

  if not found then
    raise exception 'Premio nao encontrado.' using errcode = 'P0002';
  end if;

  if coalesce(v_estoque, 0) <= 0 then
    raise exception 'Este premio esta esgotado.' using errcode = 'P0001';
  end if;

  -- Trava o extrato do operador. Linhas inexistentes nao travam, por isso a
  -- trava e feita tambem no proprio premio acima (sempre existe).
  perform 1 from public.operator_achievements
   where operator_id = v_user_id
   for update;

  select coalesce(sum(a.points), 0)
    into v_saldo
    from public.operator_achievements a
   where a.operator_id = v_user_id;

  v_saldo := v_saldo - coalesce((
    select sum(r.points_spent)
      from public.reward_redemptions r
     where r.user_id = v_user_id
       and r.status is distinct from 'cancelled'
  ), 0);

  if v_saldo < v_custo then
    raise exception 'Saldo insuficiente. Voce tem % pontos, mas este resgate custa %.',
      greatest(v_saldo, 0), v_custo using errcode = 'P0001';
  end if;

  insert into public.reward_redemptions (user_id, reward_id, points_spent, status)
  values (v_user_id, p_reward_id, v_custo, 'pending')
  returning reward_redemptions.id into v_id;

  return query select v_id, v_custo, 'pending'::text;
end;
$function$;
DROP FUNCTION IF EXISTS public.decidir_resgate(uuid, text);
COMMIT;
