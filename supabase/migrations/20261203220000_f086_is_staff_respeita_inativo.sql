-- Etapa 086: is_staff() passa a respeitar papel desativado.
--
-- Medido em producao (03/12/2026): public.is_staff() responde
--   SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid()
--                  AND role IN ('coordinator','manager','admin'))
-- sem `AND is_active = true`. app_private.has_role filtra. Duas funcoes de
-- autorizacao do mesmo sistema com criterios diferentes: quem tem o papel
-- desativado continua sendo tratado como equipe.
--
-- Usada em duas policies de leitura ampla:
--   profiles   | Staff can view all profiles
--   user_roles | Staff can view all user_roles
--
-- Impacto medido antes do deploy: 20 papeis no total, 0 inativos — ninguem
-- perde acesso agora. De agora em diante, desativar o papel de alguem corta
-- o acesso na hora, que e o efeito desejado.

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role IN ('coordinator','manager','admin')
      AND is_active = true
  );
$function$;

-- SECURITY DEFINER continua executavel por quem le as duas policies; o
-- visitante anonimo ficou de fora na etapa 236 e assim permanece.
REVOKE ALL ON FUNCTION public.is_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff() TO authenticated, service_role;
