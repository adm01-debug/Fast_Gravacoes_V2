CREATE OR REPLACE FUNCTION public.marcar_execucao_sync(p_integracao text, p_ok boolean, p_resultado text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  update public.sync_agendamentos
     set ultima_execucao = now(),
         ultimo_resultado = left(coalesce(p_resultado, case when p_ok then 'Concluido' else 'Falhou' end), 300)
   where integracao = p_integracao;
end;
$function$
