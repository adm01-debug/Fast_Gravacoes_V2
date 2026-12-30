CREATE OR REPLACE FUNCTION public.rollback_inventory_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF OLD.type = 'IN' THEN
    UPDATE public.inventory_items
    SET current_stock = current_stock - OLD.quantity, updated_at = now()
    WHERE id = OLD.item_id;
  ELSIF OLD.type = 'OUT' THEN
    UPDATE public.inventory_items
    SET current_stock = current_stock + OLD.quantity, updated_at = now()
    WHERE id = OLD.item_id;
  ELSIF OLD.type = 'TRANSFER' THEN
    NULL;
  ELSIF OLD.type = 'ADJUST' THEN
    RAISE EXCEPTION
      'Ajuste não pode ser desfeito: o saldo anterior não foi registrado. Faça um novo ajuste com a quantidade correta.'
      USING ERRCODE = '22023';
  ELSE
    RAISE EXCEPTION 'Tipo de movimento desconhecido: %.', OLD.type
      USING ERRCODE = '22023';
  END IF;
  RETURN OLD;
END;
$function$
