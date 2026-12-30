CREATE OR REPLACE FUNCTION public.remove_operator(p_operator_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'nao autenticado' USING ERRCODE = '28000';
  END IF;

  IF NOT (
    public.has_role(v_uid, 'coordinator')
    OR public.has_role(v_uid, 'manager')
    OR public.has_role(v_uid, 'admin')
  ) THEN
    RAISE EXCEPTION 'sem permissao para remover operador' USING ERRCODE = '42501';
  END IF;

  IF p_operator_id = v_uid THEN
    RAISE EXCEPTION 'nao e possivel remover o proprio operador' USING ERRCODE = '22023';
  END IF;

  -- As duas instruções ficam na mesma transação: nunca sobra vínculo sem papel.
  DELETE FROM public.operator_machines WHERE operator_id = p_operator_id;
  DELETE FROM public.user_roles WHERE user_id = p_operator_id AND role = 'operator';

  RETURN EXISTS (SELECT 1 FROM public.profiles WHERE id = p_operator_id);
END;
$function$
