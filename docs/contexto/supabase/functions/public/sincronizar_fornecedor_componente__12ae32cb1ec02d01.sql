CREATE OR REPLACE FUNCTION public.sincronizar_fornecedor_componente()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Só reage a empresas do Singu: produto (promo_produtos) e colaborador
  -- (dp_colaboradores) não são fornecedor de insumo.
  IF NEW.origem <> 'singu_empresas' THEN
    RETURN NEW;
  END IF;

  -- A empresa precisa ser fornecedor no Singu (`is_supplier`, exposto como
  -- papel 'fornecedor' pelo normalizador). Cliente que não é fornecedor não
  -- pode virar fornecedor de insumo por engano.
  IF NOT ('fornecedor' = ANY (coalesce(NEW.papeis, '{}'::text[]))) THEN
    RETURN NEW;
  END IF;

  UPDATE public.lot_components
     SET supplier = NEW.nome
   WHERE id_origem_fornecedor = NEW.id
     AND supplier IS DISTINCT FROM NEW.nome;

  RETURN NEW;
END;
$function$
