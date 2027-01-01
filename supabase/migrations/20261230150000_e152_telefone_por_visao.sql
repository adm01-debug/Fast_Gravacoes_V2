-- E152: telefone do perfil deixa de ser lido direto da tabela.
--
-- Antes: `profiles` tinha GRANT de SELECT para `authenticated` e a policy
-- "Staff can view all profiles" liberava (id = auth.uid() OR is_staff()).
-- Qualquer pessoa da equipe lia profiles.phone de TODOS os colegas com um
-- `select phone from profiles` -- a tela mascarar nao impedia a leitura
-- direta na API.
--
-- Depois: a coluna sai do alcance de quem consulta a tabela e passa a ser
-- servida por uma visao. A visao roda como dona (security_invoker=false) para
-- poder ler a coluna sem GRANT, e repete o alcance de linhas da policy
-- "Staff can view all profiles" (id = auth.uid() OR is_staff()); o CASE do
-- phone decide por papel quem ve o telefone:
--   * o proprio usuario: sempre ve o seu;
--   * coordinator/manager/admin: veem todos (tela de Usuarios edita);
--   * operator: so o proprio (linhas: o proprio + colegas, telefone NULL).
--
-- REVOKE antes de tudo para que nenhuma concessao antiga (ou padrao) continue
-- valendo mesmo se o GRANT padrao for reaplicado por outra migration.

-- Um REVOKE de COLUNA nao tem efeito enquanto existir GRANT de SELECT na
-- tabela inteira (o privilegio de tabela cobre todas as colunas). Por isso o
-- SELECT de tabela sai primeiro e volta so com as colunas permitidas.
REVOKE SELECT ON public.profiles FROM authenticated;
REVOKE SELECT ON public.profiles FROM anon;

GRANT SELECT (id, full_name, avatar_url, created_at, updated_at)
  ON public.profiles TO authenticated;
GRANT SELECT (id, full_name, avatar_url)
  ON public.profiles TO anon;

-- Coordinator/manager/admin editam usuarios e precisam do telefone alheio.
-- Separado de is_staff() para que mudar "is_staff" nao mude esta visao sem
-- alguem decidir.
CREATE OR REPLACE FUNCTION public.is_staff_gestor()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role IN ('coordinator','manager','admin')
      AND is_active = true
  );
$function$;

REVOKE ALL ON FUNCTION public.is_staff_gestor() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_staff_gestor() TO authenticated;

CREATE OR REPLACE VIEW public.profiles_com_telefone
WITH (security_invoker = false, security_barrier = true)
AS
SELECT
  p.id,
  p.full_name,
  p.avatar_url,
  p.created_at,
  p.updated_at,
  CASE
    WHEN p.id = auth.uid() THEN p.phone
    WHEN public.is_staff_gestor() THEN p.phone
    ELSE NULL
  END AS phone
FROM public.profiles p
WHERE p.id = auth.uid() OR public.is_staff();

GRANT SELECT ON public.profiles_com_telefone TO authenticated;

COMMENT ON VIEW public.profiles_com_telefone IS
  'Telefone do perfil filtrado por papel. A coluna profiles.phone nao tem GRANT para authenticated; telas que exibem telefone devem ler esta visao.';
