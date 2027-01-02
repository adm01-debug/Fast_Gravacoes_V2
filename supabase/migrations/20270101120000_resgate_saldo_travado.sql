-- Resgate de premio: conferencia de saldo uma de cada vez por operador.
--
--   1. A conta de saldo do gatilho passa a travar o premio e o operador antes de
--      somar; vale para qualquer caminho de escrita em reward_redemptions.
--   2. decidir_resgate() deixa de devolver estoque: o gatilho ja devolve, e as
--      duas devolucoes somavam duas unidades por recusa.
--
-- Nao cria tabela, nao altera regra de acesso e nao mexe em dado.
-- VOLTA: supabase/rollbacks/20270101120000_resgate_saldo_travado.sql
-- PROVA: supabase/tests/20270101120000_resgate_saldo_travado.teste.sh

BEGIN;
SET LOCAL lock_timeout = '5s';

create or replace function public.e523_validar_resgate()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_custo   integer;
  v_estoque integer;
  v_saldo   bigint;
  v_gasto   bigint;
begin
  -- O custo vem do premio, nunca do cliente.
  select t.cost_points, coalesce(t.stock, 0)
    into v_custo, v_estoque
    from public.gamification_rewards t
   where t.id = new.reward_id
   for update;

  if not found then
    raise exception 'Premio nao encontrado.' using errcode = 'P0002';
  end if;

  -- Uma escrita por operador de cada vez, ate o fim da transacao: quem espera
  -- so le o saldo depois que a anterior gravou. A ordem premio -> operador e a
  -- mesma de resgatar_recompensa().
  perform pg_advisory_xact_lock(hashtextextended('resgate:' || new.user_id::text, 0));

  -- O preco so e conferido no INSERT: um resgate ja feito guarda o custo da
  -- epoca. Se o premio mudar de preco depois, a aprovacao e o cancelamento
  -- usam new.points_spent, nao o preco atual.
  if tg_op = 'INSERT' then
    if new.points_spent is distinct from v_custo then
      raise exception 'Este premio custa % pontos; nao e possivel resgatar por %.',
        v_custo, new.points_spent using errcode = 'P0001';
    end if;

    -- -1 = sem limite: nao bloqueia.
    if coalesce(v_estoque, 0) = 0 then
      raise exception 'Este premio esta esgotado.' using errcode = 'P0001';
    end if;
  end if;

  -- Resgate cancelado nao consome saldo; ao sair de 'cancelled' ele volta a
  -- consumir, e a conta abaixo ja pega isso.
  -- O estoque volta ao cancelar e sai de novo quando o resgate e reaberto
  -- (pending/approved), mesmo que a escrita venha direto na tabela.
  if tg_op = 'UPDATE' and new.reward_id = old.reward_id and new.status is distinct from old.status then
    if new.status = 'cancelled' and coalesce(old.status, '') <> 'cancelled' then
      update public.gamification_rewards g set stock = g.stock + 1
       where g.id = new.reward_id and g.stock >= 0;
    elsif coalesce(new.status, '') <> 'cancelled' and old.status = 'cancelled' then
      if v_estoque = 0 then
        raise exception 'Este premio esta esgotado.' using errcode = 'P0001';
      end if;
      update public.gamification_rewards g set stock = g.stock - 1
       where g.id = new.reward_id and g.stock > 0;
    end if;
  end if;

  if coalesce(new.status, '') = 'cancelled' then
    return new;
  end if;

  select coalesce(sum(a.points), 0)
    into v_saldo
    from public.operator_achievements a
   where a.operator_id = new.user_id;

  select coalesce(sum(r.points_spent), 0)
    into v_gasto
    from public.reward_redemptions r
   where r.user_id = new.user_id
     and r.status is distinct from 'cancelled'
     and r.id is distinct from new.id;

  v_saldo := v_saldo - v_gasto;

  if tg_op = 'UPDATE' then
    v_custo := new.points_spent;
  end if;

  if v_saldo < v_custo then
    raise exception 'Saldo insuficiente. % tem % pontos, mas este resgate custa %.',
      'o operador', greatest(v_saldo, 0), v_custo using errcode = 'P0001';
  end if;

  return new;
end;
$fn$;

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
  -- Quem devolve o estoque do resgate recusado e o gatilho, ao ver a troca de status.
  UPDATE public.reward_redemptions SET status = p_status WHERE id = p_id;
  RETURN p_status;
END;
$function$;

REVOKE ALL ON FUNCTION public.e523_validar_resgate() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.decidir_resgate(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decidir_resgate(uuid, text) TO authenticated;

COMMIT;
