-- A.6.26 (A0520): `lot_movements.performed_by` e `performed_by_name` existiam
-- e nunca eram preenchidos — a trilha de um lote dizia o que aconteceu, nao
-- quem fez. Sem autor, a devolucao/auditoria nao tem a quem perguntar.
--
-- Carimbar no banco (e nao no cliente) garante o dado mesmo quando o insert
-- vier de edge function, script ou RPC futura. Chamada sem sessao mantem o
-- valor recebido, se houver.
CREATE OR REPLACE FUNCTION public.trg_lot_movements_performed_by()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF TG_OP = 'INSERT' AND v_uid IS NOT NULL THEN
    NEW.performed_by := COALESCE(NEW.performed_by, v_uid);
    IF NEW.performed_by_name IS NULL THEN
      SELECT COALESCE(p.full_name, u.email)
        INTO NEW.performed_by_name
        FROM auth.users u
        LEFT JOIN public.profiles p ON p.id = u.id
       WHERE u.id = v_uid;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_lot_movements_performed_by ON public.lot_movements;
CREATE TRIGGER trg_lot_movements_performed_by
BEFORE INSERT ON public.lot_movements
FOR EACH ROW EXECUTE FUNCTION public.trg_lot_movements_performed_by();

REVOKE EXECUTE ON FUNCTION public.trg_lot_movements_performed_by() FROM public, anon;
