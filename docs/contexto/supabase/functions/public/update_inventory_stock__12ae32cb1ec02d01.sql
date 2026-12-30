CREATE OR REPLACE FUNCTION public.update_inventory_stock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.type = 'IN' THEN
    UPDATE public.inventory_items
    SET current_stock = current_stock + NEW.quantity, updated_at = now()
    WHERE id = NEW.item_id;
  ELSIF NEW.type = 'OUT' THEN
    UPDATE public.inventory_items
    SET current_stock = current_stock - NEW.quantity, updated_at = now()
    WHERE id = NEW.item_id;
  ELSIF NEW.type = 'ADJUST' THEN
    UPDATE public.inventory_items
    SET current_stock = NEW.quantity, updated_at = now()
    WHERE id = NEW.item_id;
  ELSIF NEW.type = 'TRANSFER' THEN
    -- Mudança de posição: o total do item não muda, então o saldo fica como está.
    NULL;
  ELSE
    RAISE EXCEPTION 'Tipo de movimento desconhecido: %. Use IN, OUT, ADJUST ou TRANSFER.', NEW.type
      USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END;
$function$
