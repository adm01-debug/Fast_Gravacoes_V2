CREATE OR REPLACE FUNCTION public.executar_fonte_cadastros(p_origem text DEFAULT NULL::text)
 RETURNS TABLE(origem text, registros jsonb, entregue_em timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Só service_role (edge com CRON_SECRET) e admin. Sem esta checagem um
  -- usuário logado qualquer leria o lote inteiro de cadastros de outro sistema.
  IF coalesce(auth.role(), '') <> 'service_role'
     AND NOT app_private.has_role((select auth.uid()), 'admin'::app_role) THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
    SELECT f.origem, f.registros, f.entregue_em
      FROM public.cadastros_espelho_fontes f
     WHERE p_origem IS NULL OR f.origem = p_origem;
END;
$function$
