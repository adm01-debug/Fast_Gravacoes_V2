-- Resgate de premio: o saldo passa a valer sempre, e o premio sem limite volta a ser resgatavel.
--
-- CAUSA:
--   * a conta de saldo mora em resgatar_recompensa(), mas a tabela aceitava gravacao direta: qualquer
--     pessoa logada criava um resgate em seu nome, com o custo que escrevesse, sem passar pela conta;
--   * a coordenacao alterava qualquer campo do resgate (custo, dono, premio), inclusive do proprio;
--   * a funcao tratava estoque -1 (sem limite) como esgotado. Os cinco premios cadastrados estao com
--     -1, entao ninguem conseguia resgatar nada pela tela;
--   * o estoque com limite nunca baixava.
--
-- O QUE MUDA:
--   1. ninguem grava na tabela pelo app: pedir e resgatar_recompensa(), decidir e decidir_resgate();
--   2. decidir_resgate(): coordenador ou gerente, so o que esta pendente e nunca o proprio pedido.
--      Recusado, os pontos e o estoque voltam. O resgate continua no historico;
--   3. -1 = sem limite, 0 = esgotado, acima de 0 = quantos restam (baixa ao pedir).
-- Em 27/12/2026 nao havia nenhum resgate gravado.
--
-- ORDEM: a tela antiga decide gravando direto na tabela; entre o banco e a tela nova, ela mostra erro.
--
-- VOLTA: supabase/rollbacks/20261231235700_resgate_so_com_saldo.sql

BEGIN;
SET LOCAL lock_timeout = '5s';

DROP POLICY IF EXISTS "Users can create redemptions" ON public.reward_redemptions;
DROP POLICY IF EXISTS "Coordenacao aprova resgates" ON public.reward_redemptions;
REVOKE ALL ON public.reward_redemptions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.reward_redemptions TO authenticated;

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
   where gamification_rewards.id = p_reward_id and is_active
   for update;

  if not found then
    raise exception 'Premio nao encontrado.' using errcode = 'P0002';
  end if;

  -- -1 = sem limite, 0 = esgotado, acima de 0 = quantos restam.
  if v_estoque = 0 then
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

  update public.gamification_rewards set stock = stock - 1 where gamification_rewards.id = p_reward_id and stock > 0;

  return query select v_id, v_custo, 'pending'::text;
end;
$function$;

CREATE OR REPLACE FUNCTION public.decidir_resgate(p_id uuid, p_status text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  r public.reward_redemptions%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT (app_private.has_role(v_uid, 'coordinator'::public.app_role)
                           OR app_private.has_role(v_uid, 'manager'::public.app_role)
                           OR app_private.has_role(v_uid, 'admin'::public.app_role)) THEN
    RAISE EXCEPTION 'So a coordenacao decide resgates.' USING ERRCODE = '42501';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('approved', 'cancelled') THEN
    RAISE EXCEPTION 'Decisao invalida.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO r FROM public.reward_redemptions WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Resgate nao encontrado.' USING ERRCODE = 'P0002';
  END IF;
  IF r.user_id = v_uid THEN
    RAISE EXCEPTION 'Quem pediu o resgate nao decide sobre ele.' USING ERRCODE = '42501';
  END IF;
  IF r.status <> 'pending' THEN
    RAISE EXCEPTION 'Este resgate ja foi decidido.' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.reward_redemptions SET status = p_status WHERE id = p_id;
  IF p_status = 'cancelled' THEN
    UPDATE public.gamification_rewards SET stock = stock + 1 WHERE id = r.reward_id AND stock >= 0;
  END IF;
  RETURN p_status;
END;
$function$;
REVOKE ALL ON FUNCTION public.decidir_resgate(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decidir_resgate(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.resgatar_recompensa(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resgatar_recompensa(uuid) TO authenticated;

COMMIT;
